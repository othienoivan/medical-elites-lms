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
