import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../config/firebase";
import useAuth from "./useAuth";

export default function useInstitutionFinance() {
  const {currentUser,userProfile}=useAuth();
  const uid=currentUser?.uid;
  const school=userProfile?.institutionId;
  const [access,setAccess]=useState<{key:string;studentId:string}|null>(null);
  const key=JSON.stringify([uid,school]);
  useEffect(()=>{
    if(!uid || !school) return;
    return onSnapshot(query(collection(db,"students"),where("authUid","==",uid)),snapshot=>{
      const match=snapshot.docs.find(d=>d.get("institutionId")===school && d.get("status")==="active");
      setAccess({key,studentId:match?.id??""});
    },()=>setAccess({key,studentId:""}));
  },[uid,school,key]);
  if(!uid || !school || userProfile?.isActive===false) return "";
  return access?.key===key ? access.studentId : null;
}
