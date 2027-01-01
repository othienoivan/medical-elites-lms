import { HttpsError } from "firebase-functions/v2/https";
export {tier, TIERS} from "./tiers";
export function codeOf(input:unknown) {
  const code=String(input??"").trim().toUpperCase();
  if(code&&!/^[A-Z0-9_-]{1,40}$/.test(code)) throw new HttpsError("invalid-argument","Use up to 40 letters, numbers, hyphens or underscores.");
  return code;
}
export function discountFor(amount:number,type:string,value:number,cap:number) {
  if(!["percentage","fixed"].includes(type)||!Number.isFinite(value)||value<=0||(type==="percentage"&&value>100)||!Number.isFinite(cap)||cap<0)
    throw new HttpsError("failed-precondition","This coupon has invalid terms.");
  return Math.min(amount,Math.round(Math.min(type==="percentage"?amount*value/100:value,cap||amount)));
}
export function splitFor(amount:number,rate:number) {
  if(!Number.isSafeInteger(amount)||amount<0||!Number.isInteger(rate)||rate<0||rate>100) throw new HttpsError("invalid-argument","Invalid split.");
  const platform=Math.round(amount*rate/100);
  return {platform,seller:amount-platform};
}
export function validClaim(billing:string,email:unknown,verified:unknown) {
  return verified===true && typeof email==="string" && Boolean(billing.trim()) && billing.trim().toLowerCase()===email.trim().toLowerCase();
}
export function nextMonth(start:Date) {
  const end=new Date(start);
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth()+1);
  end.setUTCDate(Math.min(start.getUTCDate(),new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate()));
  return end;
}

// Flutterwave applies a percentage split to the net collected amount.
// Mixed carts use flat_subaccount, so a fee cannot be inferred per seller.
export function directBreakdown(gross:number, settled:unknown, currency:string,
  routes:Array<{sellerId:string;commission:number;direct:boolean;seller:number}>,
  items:Array<Record<string,unknown>>) {
  const rows = new Map<string,{fee:number|null;platform:number|null;seller:number}>();
  if(currency!=="UGX" || !Number.isSafeInteger(gross) || gross<=0 ||
    typeof settled!=="number" || !Number.isFinite(settled) || settled<=0 || settled>gross) return rows;
  const cents = Math.round(settled*100);
  if(Math.abs(settled*100-cents)>0.00001 || !Number.isSafeInteger(cents)) return rows;
  const lines=items.map(i=>({id:String(i.productId??""),seller:i.sellerId,amount:Number((i.price as {amount:number})?.amount)}));
  if(lines.some(l=>!l.id || !Number.isSafeInteger(l.amount)||l.amount<0) ||
     new Set(lines.map(l=>l.id)).size!==lines.length ||
     lines.reduce((n,l)=>n+l.amount,0)!==gross) return rows;
  for(const route of routes){
    if(!route.direct) continue;
    const own=lines.filter(l=>l.seller===route.sellerId && l.amount>0);
    const total=own.reduce((n,l)=>n+l.amount,0);
    if(!total || !Number.isInteger(route.commission)||route.commission<0||route.commission>100) continue;
    const single=routes.length===1;
    if(single && total!==gross) continue;
    const platform=Math.round(cents*route.commission/100);
    const seller=single?cents-platform:route.seller*100;
    if(!Number.isSafeInteger(seller)||seller<0||seller>cents) continue;
    // Cumulative rounding keeps line totals equal to the order total.
    let before=0;
    for(const line of own){
      const after=before+line.amount;
      const part=(n:number)=>Math.round(after/total*n)-Math.round(before/total*n);
      const net=part(cents);
      const share=part(seller);
      rows.set(line.id,{fee:single?(line.amount*100-net)/100:null,
        platform:single?(net-share)/100:null,seller:share/100});
      before=after;
    }
  }
  return rows;
}
