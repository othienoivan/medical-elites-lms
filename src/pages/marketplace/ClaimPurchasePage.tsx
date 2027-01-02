import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { sendEmailVerification } from "firebase/auth";
import { reconcileCommercePayment } from "../../domains/finance/infrastructure/commerceRepository";
import useAuth from "../../hooks/useAuth";

export default function ClaimPurchasePage(){
  const {currentUser,loading}=useAuth();
  const [params]=useSearchParams();
  const transactionReference=params.get("tx_ref")||"";
  const transactionId=params.get("transaction_id")||"coupon-"+transactionReference;
  const cancelled=["failed","cancelled","canceled"].includes(params.get("status")||"");
  const [attempt,retry]=useState(0);
  const [message,setMessage]=useState("");
  const [done,setDone]=useState(false);
  useEffect(()=>{
    if(!currentUser||loading||cancelled||!transactionReference) return;
    let live=true;
    void (async()=>{
      try{
        setMessage("Checking payment and account…");
        await currentUser.reload();
        if(!live)return;
        if(!currentUser.emailVerified){
          setMessage("Verify your checkout email, then select Check again.");
          return;
        }
        await currentUser.getIdToken(true);
        await reconcileCommercePayment({transactionReference,transactionId});
        try {
          const key="me.cart.order."+transactionReference;
          const purchased=JSON.parse(sessionStorage.getItem(key) ?? "[]") as string[];
          if(purchased.length){
            const items=JSON.parse(sessionStorage.getItem("me.guest.cart") ?? "[]");
            sessionStorage.setItem("me.guest.cart",JSON.stringify(items.filter((item:{productId:string})=>!purchased.includes(item.productId))));
            sessionStorage.removeItem(key);
          }
        } catch { /* Local cleanup cannot invalidate a verified purchase. */ }
        if(live)setDone(true);
      }catch(e){if(live)setMessage(e instanceof Error?e.message:"Payment could not be verified. Do not pay again.");}
    })();
    return ()=>{live=false};
  },[currentUser,loading,transactionId,transactionReference,attempt,cancelled]);
  if(loading)return <p>Loading account…</p>;
  if(cancelled||!transactionReference)return <Link to="/marketplace">Checkout incomplete. Return to the marketplace</Link>;
  if(!currentUser)return <Navigate replace to={"/login?role=student&redirect="+encodeURIComponent("/marketplace/claim?"+params.toString())}/>;
  if(done)return <Navigate replace to="/student/purchases"/>;
  return <main className="mx-auto my-16 max-w-lg rounded-2xl border bg-white p-8 shadow-sm">
    <h1 className="text-2xl font-bold">Connect your purchase</h1>
    <p className="my-4" role="status">{message}</p>
    <p className="mb-5 text-sm">Use the email you entered at checkout. Keep this page open until verification is complete.</p>
    <button className="rounded-xl bg-brand-primary px-5 py-3 text-white" onClick={()=>retry(n=>n+1)}>Check again</button>
    {!currentUser.emailVerified && <button className="ml-3 underline" onClick={()=>void sendEmailVerification(currentUser).then(()=>setMessage("Verification email sent.")).catch(()=>setMessage("Please wait before requesting another email."))}>Send verification email</button>}
  </main>;
}
