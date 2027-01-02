import {useState,useEffect} from "react";
import {httpsCallable} from "firebase/functions";
import {functions} from "../../config/firebase";

type Destination = {status:string;masked:string;revision:string|null};
const call = httpsCallable<object,Destination>(functions,"airtelDestination");
export function AirtelSettings({review=false}:{review?:boolean}){
  const [record,setRecord]=useState<Destination>();
  const [seller,setSeller]=useState("");
  const [phone,setPhone]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    if(review) return;
    let active=true;
    void call({action:"status"}).then(r=>{if(active)setRecord(r.data)})
      .catch(()=>{if(active)setError("Could not load payment settings. Refresh to retry.")});
    return ()=>{active=false};
  },[review]);
  async function submit(action:string){
    setBusy(true);
    setError("");
    try{
      const result=await call({action,sellerId:seller.trim(),phone:action==="reject"?"":phone,
        revision:record?.revision??null,ownershipChecked:action==="approve"});
      setRecord(result.data);
      setPhone("");
    }catch(e){setError(e instanceof Error?e.message:"Unable to save this request.")}
    finally{setBusy(false)}
  }
  const button="rounded-xl bg-brand-primary p-3 text-white disabled:opacity-50";
  const entry=review?record?.status==="pending":record && ["unlinked","rejected"].includes(record.status);
  return <fieldset disabled={busy} className="my-5 grid gap-3 rounded-2xl border bg-white p-5">
    <legend className="px-2 text-lg font-bold">Airtel Money Uganda</legend>
    <p className="text-sm">Automatic transfers are off. Verification allows balances of UGX 50,000 or more to enter payout review. Transfer fees come from your balance.</p>
    {review && <>
      <label>Tutor UID<input className="input w-full" value={seller} onChange={e=>{setSeller(e.target.value);setRecord(undefined);setPhone("");setError("")}}/></label>
      <button type="button" className={button} disabled={!seller.trim()} onClick={()=>void submit("inspect")}>Find payment request</button>
    </>}
    {record && <p role="status" className="font-semibold capitalize">{record.status} {record.masked}</p>}
    {entry && <>
      <label>{review?"Independently confirmed Airtel number":"Your Airtel Money number"}
        <input type="tel" autoComplete="off" maxLength={18} placeholder="+256 7XX XXX XXX" className="input w-full" value={phone} onChange={e=>setPhone(e.target.value)}/>
      </label>
      <p className="text-sm">{review?"Confirm the registered owner and network independently before approval.":"Finance will verify ownership and the network. Never provide a PIN or OTP."}</p>
      <button type="button" className={button} disabled={!phone.trim()} onClick={()=>void submit(review?"approve":"submit")}>{review?"I verified the owner and network. Approve":"Submit for verification"}</button>
      {review && <button type="button" onClick={()=>void submit("reject")}>Reject request</button>}
    </>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </fieldset>;
}
