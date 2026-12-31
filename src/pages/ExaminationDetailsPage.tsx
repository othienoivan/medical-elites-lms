import { Archive, ArrowLeft, Copy, Download, Edit, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import CandidatePaperPreview from "../components/assessment/CandidatePaperPreview";
import MarkingGuidePreview from "../components/assessment/MarkingGuidePreview";
import TutorLayout from "../components/layout/TutorLayout";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { createExaminationVersions, getExaminationById, updateExamination } from "../firebase/examinations";
import type { Examination } from "../models/Examination";
import { downloadElementAsPdf, downloadRemoteFile, downloadTextFile } from "../utils/examinationDownloads";

export default function ExaminationDetailsPage() {
  const { examId } = useParams(); const navigate = useNavigate();
  const [examination,setExamination]=useState<Examination|null>(null); const [loading,setLoading]=useState(true); const [preview,setPreview]=useState<"candidate"|"marking">("candidate"); const [working,setWorking]=useState(false);
  useEffect(()=>{let active=true;async function load(){if(!examId){setLoading(false);return;}try{const data=await getExaminationById(examId);if(active)setExamination(data);}finally{if(active)setLoading(false)}}void load();return()=>{active=false}},[examId]);
  async function createVersions(){if(!examination)return;const raw=prompt("How many shuffled versions? Enter 2 to 4.","2");if(!raw)return;const count=Number(raw);if(!Number.isInteger(count)||count<2||count>4){alert("Enter a whole number from 2 to 4.");return;}try{setWorking(true);await createExaminationVersions(examination,count);alert(`${count} draft versions created.`);navigate("/tutor/exams");}finally{setWorking(false)}}
  async function archive(){if(!examination||!confirm("Archive this examination?"))return;try{setWorking(true);await updateExamination(examination.id,{status:"archived"});setExamination({...examination,status:"archived"});}finally{setWorking(false)}}
  async function waitForPreview(kind:"candidate"|"marking") { setPreview(kind); await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))); }
  const [downloadStatus, setDownloadStatus] = useState("");
  const [downloadError, setDownloadError] = useState("");
  async function downloadOriginal(kind: "candidate" | "marking") {
    if (!examination || working) return;
    const paper = kind === "candidate";
    const label = paper ? "examination paper" : "marking guide";
    const path = paper ? examination.uploadedExamFilePath : examination.uploadedMarkingGuideFilePath;
    const url = paper ? examination.uploadedExamUrl : examination.uploadedMarkingGuideUrl;
    const fileName = paper ? examination.uploadedExamFileName : examination.uploadedMarkingGuideFileName;
    const suffix = paper ? "examination" : "marking-guide";
    setWorking(true);
    setDownloadError("");
    setDownloadStatus(`Preparing the ${label}…`);
    try {
      if (path || url) {
        // A migrated record may have only its verified Storage path.
        const source = path ? `private-storage:${path}` : url;
        if (source) await downloadRemoteFile(source, fileName || `${examination.title}-${suffix}`);
      } else if (!paper && examination.generatedMarkingGuideText) {
        downloadTextFile(examination.generatedMarkingGuideText, examination.title);
      } else {
        await waitForPreview(kind);
        await downloadElementAsPdf("examination-preview-download", examination.title, suffix);
      }
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      setDownloadError(code === "storage/unauthorized" || code === "storage/unauthenticated"
        ? `Your account cannot download this ${label}. Check that you are signed in as the uploader or an authorized administrator.`
        : code === "storage/object-not-found"
          ? `The original ${label} is missing. Contact the uploader.`
          : `The ${label} could not be downloaded. Check your connection and retry. If it still fails, contact support.`);
    } finally {
      setDownloadStatus("");
      setWorking(false);
    }
  }
  return <TutorLayout title="Examination Details" subtitle="Preview, print, version and manage the examination paper.">{loading?<Card>Loading examination...</Card>:!examination?<Card>Examination not found.</Card>:<div className="space-y-6">
    <div className="flex flex-wrap justify-end gap-3 print:hidden"><Button variant="outline" onClick={()=>navigate("/tutor/exams")}><ArrowLeft size={17}/>Back to Bank</Button><Button variant="outline" onClick={()=>setPreview(preview==="candidate"?"marking":"candidate")}>{preview==="candidate"?"Show Marking Guide":"Show Candidate Paper"}</Button><Button variant="outline" disabled={working} onClick={()=>void downloadOriginal("candidate")}><Download size={17}/>Download Examination</Button><Button variant="outline" disabled={working} onClick={()=>void downloadOriginal("marking")}><Download size={17}/>Download Marking Guide</Button><Button variant="outline" onClick={()=>window.print()}><Printer size={17}/>Print / Save PDF</Button><Button variant="outline" disabled={working} onClick={createVersions}><Copy size={17}/>Create Versions</Button><Button variant="outline" disabled={working||examination.status==="archived"} onClick={archive}><Archive size={17}/>Archive</Button><Button onClick={()=>navigate(`/tutor/exams/${examination.id}/builder`)}><Edit size={17}/>Open Builder</Button></div>
    {downloadStatus && <p role="status" className="font-medium text-slate-700 print:hidden">{downloadStatus}</p>}
    {downloadError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800 print:hidden">{downloadError}</p>}
    <Card><div className="grid gap-3 text-sm md:grid-cols-4"><Metric label="Status" value={examination.status}/><Metric label="Pass mark" value={`${examination.passMark??50}%`}/><Metric label="Attempts" value={`${examination.attemptsAllowed??1}`}/><Metric label="Duration" value={`${examination.durationMinutes??0} minutes`}/></div></Card>
    <div id="examination-preview-download">{preview==="candidate"?<CandidatePaperPreview examination={examination}/>:<MarkingGuidePreview examination={examination}/>}</div></div>}</TutorLayout>;
}
function Metric({label,value}:{label:string;value:string}){return <div className="rounded-xl bg-slate-50 p-3"><p className="font-semibold text-slate-500">{label}</p><p className="mt-1 font-bold capitalize text-slate-950">{value}</p></div>}

