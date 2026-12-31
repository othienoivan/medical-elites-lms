import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";

import { auth, db } from "../config/firebase";
import type { ExaminationSubmission } from "../models/ExaminationSubmission";
import { getFormalExaminationResults, reviewFormalExamination } from "./formalExaminations";

const COLLECTION = "examinationSubmissions";
const REVIEW_COLLECTION = "examinationMarkingReviews";

export async function getOwnExaminationSubmission(examinationId: string) {
  return (await getFormalExaminationResults()).find(item=>item.examinationId===examinationId)??null;
}
export async function saveAiExaminationMarkingSuggestion(id:string,score:number,feedback:string):Promise<void>{
  await reviewFormalExamination(id,"suggest",score,feedback);
}

export async function getTutorExaminationSubmissions(): Promise<ExaminationSubmission[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const snapshot = await getDocs(query(collection(db,COLLECTION),where("ownerUserId","==",user.uid)));
  const reviewSnapshot=await getDocs(query(collection(db,REVIEW_COLLECTION),where("ownerUserId","==",user.uid)));
  const reviews=new Map(reviewSnapshot.docs.map(item=>[item.id,item.data()]));
  const submissions = snapshot.docs.map(item=>({...(item.data() as Omit<ExaminationSubmission,"id">),...(reviews.get(item.id)||{}),id:item.id}));
  return Promise.all(submissions.map(async (item) => {
    if (item.studentName && item.studentName !== "Student") return item;
    const profile = await getDoc(doc(db,"users",item.studentId));
    const data = profile.data() || {};
    return {...item,studentName:String(data.fullName||data.displayName||data.name||item.studentName||"Student")};
  }));
}

export async function getOwnExaminationSubmissions() {
  return getFormalExaminationResults();
}

export async function markExaminationSubmission(id:string, score:number, _totalMarks:number, tutorFeedback:string):Promise<void>{
  await reviewFormalExamination(id,"mark",score,tutorFeedback);
}

export async function releaseExaminationResults(id:string):Promise<void>{
  await reviewFormalExamination(id,"release");
}
