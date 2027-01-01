import type { Plan } from "./Plan";

export const TUTOR_FREE_PLAN_ID = "tutor_free";

import { ENTITLEMENT_KEYS } from "./Plan";
import { TIERS } from "../../functions/src/tiers";

export const TUTOR_PLANS:Plan[]=Object.entries(TIERS).map(([id,t])=>({
  id,name:t.name,code:id.toUpperCase(),audience:"tutor",billingInterval:t.price?"monthly":"none",
  priceMinor:t.price,currency:"UGX",commissionBasisPoints:t.commission*100,isActive:true,status:"active",
  enabledEntitlements:t.name==="Pro"?[...ENTITLEMENT_KEYS]:t.name==="Plus"?
    ["MARKETPLACE_SELLING","AI_QUESTION_GENERATION","AI_LESSON_GENERATION","ADVANCED_ANALYTICS","PROFESSIONAL_EXAM_BUILDER"]:
    ["MARKETPLACE_SELLING","AI_QUESTION_GENERATION","AI_LESSON_GENERATION"],
  limits:{maxStudents:t.price?-1:25,maxTutors:1,maxCourseUnits:t.price?-1:3,storageBytes:t.storage,monthlyAiCredits:t.ai<0?-1:t.ai*30},
  description:t.name==="Go"?"Sell courses and resources, teach up to 25 students and manage 3 course units.":
    t.name==="Plus"?"Everything in Go, plus advanced analytics, professional exams and unlimited students and course units.":
    "Everything in Plus, including certificates, white labelling and all advanced tools."
}));
export const TUTOR_FREE_PLAN=TUTOR_PLANS[0];

export function effectivePlan(
  plan: Plan | null | undefined,
  audience?: "institution" | "tutor" | "student" | null,
): Plan | null {
  if (plan?.isActive) return plan;
  return audience === "tutor" ? TUTOR_FREE_PLAN : plan ?? null;
}
