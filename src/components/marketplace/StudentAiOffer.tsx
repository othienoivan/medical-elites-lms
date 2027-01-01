import {useEffect,useState} from "react";
import {httpsCallable} from "firebase/functions";
import {functions} from "../../config/firebase";
import useAuth from "../../hooks/useAuth";
import {createCommerceCheckout,reconcileCommercePayment} from "../../domains/finance/infrastructure/commerceRepository";
import PaymentMethodSelector,{type MarketplacePaymentMethod} from "./PaymentMethodSelector";

export default function StudentAiOffer(){
  const {currentUser}=useAuth();
  const [method,setMethod]=useState<MarketplacePaymentMethod|null>(null),[phone,setPhone]=useState("");
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[active,setActive]=useState<boolean|null>(null);
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    let live=true;
    void (async()=>{
      const params=new URLSearchParams(location.search);
      const transactionReference=params.get("tx_ref"),transactionId=params.get("transaction_id");
      if(transactionReference&&transactionId){
        await reconcileCommercePayment({transactionReference,transactionId});
        if(live)history.replaceState({}, "",location.pathname);
      }
      const result=await httpsCallable<unknown,{active:boolean}>(functions,"studentAiStatus")({});
      if(live)setActive(result.data.active);
    })().catch(()=>{if(live)setMessage("Unable to check AI access. Refresh before paying again.");});
    return ()=>{live=false;};
  },[currentUser]);
  async function upgrade(){
    if(!currentUser||!method||busy)return;
    setBusy(true);
    try{
      const result=await createCommerceCheckout({purpose:"subscription",planId:"student_ai",fullName:currentUser.displayName||"Student",email:currentUser.email||"",phoneNumber:phone,paymentMethod:method,returnUrl:location.origin+"/ai-assistant",idempotencyKey:crypto.randomUUID()});
      location.assign(result.checkoutUrl);
    }catch(e){setMessage(e instanceof Error?e.message:"Unable to open checkout.");setBusy(false);}
  }
  return <section className="mb-5 grid gap-3 rounded-2xl border bg-white p-5">
    <h2 className="text-lg font-bold">Student AI · UGX 10,000 / month</h2>
    <p>{active?"Active · 50 requests per day":"Increase your daily allowance from 5 to 50 requests. Pay monthly without automatic renewal."}</p>
    {active===false&&!open&&<button className="justify-self-start font-bold text-brand-link" onClick={()=>setOpen(true)}>Get Student AI</button>}
    {active===false&&open&&<><PaymentMethodSelector method={method} onMethodChange={setMethod} phone={phone} onPhoneChange={setPhone} disabled={busy}/>
      <button className="rounded-xl bg-brand-primary p-3 text-white" disabled={!method||busy||(method==="mobile_money"&&!phone.trim())} onClick={()=>void upgrade()}>Pay UGX 10,000</button></>}
    <p role="status">{message}</p>
  </section>;
}
