import {AirtelSettings} from "./AirtelSettings";
import { useEffect,useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../../config/firebase";

export function SellerSettlement(){
  const [status,setStatus]=useState("Checking settlement account…");
  const [terms,setTerms]=useState<{plan:string;commission:number}>();
  useEffect(()=>{
    void httpsCallable<unknown,{verified:boolean;plan:string;commission:number}>(functions,"sellerSettlementStatus")({}).then(r=>{setTerms(r.data);setStatus(r.data.verified?"Flutterwave split payments linked":"Wallet payouts active")}).catch(()=>setStatus("Payout status unavailable"));
  },[]);
  return <section className="rounded-2xl border bg-white p-5">
    <h2 className="text-lg font-bold">{status}</h2>
    {terms?.plan && <p className="mt-2 font-semibold">{terms.plan} · Your share {100-terms.commission}% · Platform {terms.commission}%</p>}
    <p className="my-2 text-sm">Single-seller Flutterwave splits use the amount after processing fees. Mixed carts and wallet credits use the discounted sale price.</p>
    <p className="my-2 text-sm">Once finance verifies your collection subaccount, Flutterwave splits new sales and settles your share on its settlement schedule. Until then, earnings continue to your wallet.</p>
    <a href="https://app.flutterwave.com/signup?referrals=RV1669619" target="_blank" rel="noopener noreferrer" className="font-bold text-brand-link underline">Sign up for Flutterwave</a>
    <p className="mt-2 text-sm">Already registered? Contact platform finance to verify your settlement account. Never send your password, secret key or OTP.</p>
    <AirtelSettings/>
  </section>;
}

type Preview={id:string;seller:string;business:string;country:string};
export function SettlementReview(){
  const [sellerId,seller]=useState(""),[accountId,account]=useState("");
  const [preview,show]=useState<Preview|null>(null);
  const [message,notify]=useState(""),[busy,setBusy]=useState(false);
  async function submit(){
    setBusy(true);notify("");
    try{
      const result=await httpsCallable<object,Preview>(functions,"reviewSettlementAccount")({
        action:preview?"link":"preview",sellerId:sellerId.trim(),accountId:accountId.trim(),
        ...(preview?{expectedId:preview.id,ownershipChecked:true}:{})
      });
      if(!preview) show(result.data);
      else{notify("Settlement account linked.");show(null);seller("");account("");}
    }catch(e){notify(e instanceof Error?e.message:"Unable to verify payee.");show(null);}
    finally{setBusy(false);}
  }
  return <section className="mb-5 grid gap-3 rounded-2xl border bg-white p-6">
    <h2 className="text-xl font-bold">Flutterwave settlement</h2>
    <p>New marketplace sales use Go 30%, Plus 15% or Pro 5% commission. Other commission rules apply to legacy transactions.</p>
    <label>Seller UID<input className="input w-full" value={sellerId} disabled={busy} onChange={e=>{seller(e.target.value);show(null);}}/></label>
    <label>Numeric collection subaccount ID<input inputMode="numeric" className="input w-full" value={accountId} disabled={busy} onChange={e=>{account(e.target.value);show(null);}}/></label>
    {preview&&<p>Tutor {preview.seller} · Payee {preview.business} · {preview.country} · {preview.id}. Verify ownership independently before linking. This redirects future earnings.</p>}
    <button className="rounded-xl bg-brand-primary p-3 text-white" disabled={!sellerId||!accountId||busy} onClick={()=>void submit()}>{preview?"I verified ownership. Link this payee":"Check with Flutterwave"}</button>
    <p role="status">{message}</p>
    <AirtelSettings review/>
  </section>;
}
