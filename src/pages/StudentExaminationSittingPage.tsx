import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle, Clock, Maximize, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { getFormalExamination, startFormalExamination, saveFormalAnswers, submitFormalExamination, type StudentFormalExamination, type StudentFormalResult, type FormalSession } from "../firebase/formalExaminations";

export default function StudentExaminationSittingPage() {
  const {examId}=useParams(),navigate=useNavigate();
  const [exam,setExam]=useState<StudentFormalExamination|null>(null),[submission,setSubmission]=useState<StudentFormalResult|null>(null);
  const [session,setSession]=useState<FormalSession|null>(null),[answers,setAnswers]=useState<Record<string,string>>({});
  const [currentIndex,setCurrentIndex]=useState(0),[loading,setLoading]=useState(true),[starting,setStarting]=useState(false);
  const [submitting,setSubmitting]=useState(false),[remainingSeconds,setRemainingSeconds]=useState(0),[error,setError]=useState(""),[saveStatus,setSaveStatus]=useState("");
  const answersRef=useRef<Record<string,string>>({}),deadline=useRef(0),dirty=useRef(false),saving=useRef(false),busy=useRef(false),finished=useRef(false),auto=useRef(false);
  const fullscreenSupported=typeof document!=="undefined"&&typeof document.documentElement.requestFullscreen==="function";
  useEffect(()=>{
    let active=true;
    if(!examId){setLoading(false);return;}
    getFormalExamination(examId).then(data=>{if(active){setExam(data.examination);setSubmission(data.submission);finished.current=Boolean(data.submission);}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Unable to load examination.");}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[examId]);
  function change(key:string,value:string) {
    if(busy.current||finished.current||performance.now()>=deadline.current)return;
    const next={...answersRef.current,[key]:value};answersRef.current=next;setAnswers(next);dirty.current=true;setSaveStatus("Unsaved changes…");
  }
  async function start() {
    if(!examId||starting)return;setStarting(true);setError("");
    try {
      if(fullscreenSupported&&!document.fullscreenElement)await document.documentElement.requestFullscreen();
      const data=await startFormalExamination(examId);
      deadline.current=performance.now()+Math.max(0,data.deadlineMs-data.serverNowMs);
      answersRef.current=data.answers;setAnswers(data.answers);setCurrentIndex(0);setRemainingSeconds(Math.max(0,Math.ceil((deadline.current-performance.now())/1000)));setSession(data);
    }catch(e){setError(e instanceof Error?e.message:"Unable to start examination.");if(document.fullscreenElement)await document.exitFullscreen().catch(()=>undefined);}
    finally{setStarting(false);}
  }
  const finalizeRef=useRef<(event?:string)=>Promise<void>>(async()=>{});
  finalizeRef.current=async(event="manual")=>{
    if(!examId||!session||finished.current||busy.current)return;
    busy.current=true;setSubmitting(true);setError("");
    try{
      const result=await submitFormalExamination(examId,session.sessionId,answersRef.current,event);
      finished.current=true;setSubmission(result);
      if(document.fullscreenElement)await document.exitFullscreen().catch(()=>undefined);
    }catch(e){
      setError(e instanceof Error?e.message:"Unable to confirm submission. Please retry.");
      // If the scheduler already finalized while the network was interrupted,
      // fetch the trusted result rather than letting a learner start again.
      try{const result=await getFormalExamination(examId);if(result.submission){finished.current=true;setSubmission(result.submission);}}catch{/* retry remains available */}
    }finally{busy.current=false;setSubmitting(false);}
  };
  useEffect(()=>{
    if(!session||submission||!examId)return;
    const tick=()=>{const remaining=Math.max(0,Math.ceil((deadline.current-performance.now())/1000));setRemainingSeconds(remaining);if(remaining===0&&!auto.current){auto.current=true;void finalizeRef.current("deadline");}};
    const flush=async()=>{
      if(!dirty.current||saving.current||busy.current||finished.current||performance.now()>=deadline.current)return;
      dirty.current=false;saving.current=true;setSaveStatus("Saving responses…");
      try{await saveFormalAnswers(examId,session.sessionId,answersRef.current);setSaveStatus(dirty.current?"Unsaved changes…":"Responses saved.");}
      catch{dirty.current=true;setSaveStatus("Responses not saved. Check your connection; only server-saved answers count at expiry.");}
      finally{saving.current=false;}
    };
    const visible=()=>{if(document.hidden)void finalizeRef.current("visibility");};
    const fullscreen=()=>{if(fullscreenSupported&&!document.fullscreenElement)void finalizeRef.current("fullscreen");};
    tick();const timer=window.setInterval(tick,250),saveTimer=window.setInterval(()=>void flush(),1500);
    window.addEventListener("online",flush);document.addEventListener("visibilitychange",visible);
    if(fullscreenSupported)document.addEventListener("fullscreenchange",fullscreen);
    return()=>{window.clearInterval(timer);window.clearInterval(saveTimer);window.removeEventListener("online",flush);document.removeEventListener("visibilitychange",visible);document.removeEventListener("fullscreenchange",fullscreen);};
  },[session,submission,examId,fullscreenSupported]);
  if(loading)return <Shell><Card>Loading examination…</Card></Shell>;
  if(submission)return <Shell><Card className="text-center"><CheckCircle size={54} className="mx-auto text-emerald-600"/><h1 className="mt-4 text-2xl font-bold">{submission.released?"Examination results released":"Examination submitted"}</h1><p className="mt-2 text-slate-600">{submission.released?"Your tutor has released your result and corrections.":"Your answers are locked and awaiting tutor review."}</p>{submission.released&&<div className="mt-5 space-y-4 text-left"><p className="rounded-xl bg-blue-50 p-4 text-xl font-bold text-blue-900">Score: {submission.score}/{submission.totalMarks} ({submission.percentage??0}%)</p><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950"><h2 className="font-bold">Tutor corrections and feedback</h2><p className="mt-2 whitespace-pre-wrap">{submission.tutorFeedback||"No additional corrections were provided."}</p></div></div>}<Button className="mt-5" onClick={()=>navigate("/examinations")}>Back to Examinations</Button></Card></Shell>;
  if(!exam)return <Shell><Card><p role="alert">{error||"Examination is not available."}</p><Button className="mt-4" onClick={()=>navigate("/examinations")}>Back to Examinations</Button></Card></Shell>;
  if(!session)return <Shell><Card className="text-center"><Maximize size={54} className="mx-auto text-blue-700"/><h1 className="mt-4 text-2xl font-bold">Ready to begin {exam.title}?</h1><p className="mt-3 text-slate-600">Your server-controlled examination timer starts when you open the paper. Refreshing cannot reset it. Leaving full screen or changing tabs requests automatic submission. Only saved responses count if time expires while offline.</p><p className="mt-4 font-semibold">{exam.timeAllowed||`${exam.durationMinutes} minutes`}</p>{exam.candidateInstructions&&<p className="mt-3 whitespace-pre-wrap">{exam.candidateInstructions}</p>}{error&&<p role="alert" className="mt-3 text-red-700">{error}</p>}<Button className="mt-6" disabled={starting||!exam.onlineAvailable} onClick={()=>void start()}><Maximize size={18}/>{starting?"Opening…":fullscreenSupported?"Start Full-Screen Examination":"Start Secure Examination"}</Button>{!exam.onlineAvailable&&<p className="mt-3 text-amber-700">{exam.publicCampaign?"Public campaign paper. Ask your tutor for a private copy.":"Online paper unavailable."}</p>}</Card></Shell>;
  const questions=session.questions,question=questions[currentIndex],key=question.answerKey,expired=remainingSeconds===0;
  const answered=questions.filter(q=>Boolean(answers[q.answerKey]?.trim())).length;
  return <div className="min-h-screen bg-slate-100 p-4 sm:p-6"><div className="mx-auto max-w-6xl">
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950 p-4 text-white"><div><p className="text-sm text-slate-300">{exam.courseUnitTitle}</p><h1 className="text-xl font-bold">{exam.title}</h1></div><div className="flex gap-3"><span className="rounded-xl bg-slate-800 px-4 py-2 font-bold">{answered}/{questions.length} answered</span><span className="flex items-center gap-2 rounded-xl bg-red-700 px-4 py-2 font-bold"><Clock size={17}/>{formatTimer(remainingSeconds)}</span></div></header>
    {error&&<p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {saveStatus&&<p role="status" className="mb-3 text-sm text-slate-600">{saveStatus}</p>}
    <div className="grid gap-5 lg:grid-cols-[220px_1fr]"><Card><p className="font-bold">Question Navigator</p><div className="mt-4 grid grid-cols-5 gap-2 lg:grid-cols-4">{questions.map((q,index)=><button key={q.answerKey} type="button" onClick={()=>setCurrentIndex(index)} className={`rounded-lg p-2 text-sm font-bold ${index===currentIndex?"bg-blue-700 text-white":answers[q.answerKey]?"bg-emerald-100 text-emerald-800":"bg-slate-100 text-slate-700"}`}>{q.displayNumber}</button>)}</div><p className="mt-5 flex items-center gap-2 text-xs text-amber-700"><AlertTriangle size={15}/>Leaving full screen requests submission.</p></Card>
    <Card><p className="text-sm font-bold uppercase tracking-wide text-blue-700">{question.section}</p><div className="mt-3 flex items-start gap-3"><span className="rounded-xl bg-blue-700 px-4 py-2 text-lg font-black text-white">{question.displayNumber}</span><p className="pt-2 text-lg font-semibold leading-8">{question.prompt}</p></div>
    {question.options.length>0?<div className="mt-6 space-y-3">{question.options.map(option=><label key={option.label} className={`flex gap-3 rounded-xl border p-4 ${answers[key]===option.label?"border-blue-600 bg-blue-50":"border-slate-200"}`}><input type="radio" disabled={expired||submitting} name={key} checked={answers[key]===option.label} onChange={()=>change(key,option.label)}/><span><strong>{option.label}.</strong> {option.text}</span></label>)}</div>:<textarea disabled={expired||submitting} maxLength={12000} value={answers[key]||""} onChange={e=>change(key,e.target.value)} className="mt-6 min-h-64 w-full rounded-xl border border-slate-300 p-4 leading-7" placeholder="Enter your answer…"/>}
    <div className="mt-7 flex flex-wrap justify-between gap-3"><Button variant="outline" disabled={currentIndex===0} onClick={()=>setCurrentIndex(i=>i-1)}><ArrowLeft size={17}/>Back</Button>{currentIndex<questions.length-1&&!expired?<Button onClick={()=>setCurrentIndex(i=>i+1)}>Next<ArrowRight size={17}/></Button>:<Button disabled={submitting} onClick={()=>{if(expired||confirm(`Submit all ${questions.length} questions for marking?`))void finalizeRef.current();}}><Send size={17}/>{submitting?"Submitting…":expired?"Confirm submission":"Submit Examination"}</Button>}</div></Card></div>
  </div></div>;
}
function Shell({children}:{children:React.ReactNode}){return <div className="mx-auto max-w-4xl px-4 py-8">{children}</div>}
function formatTimer(seconds:number){return `${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;}
