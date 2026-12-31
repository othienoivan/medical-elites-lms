import { createHash } from "node:crypto";
import { getApp } from "firebase-admin/app";
import { FieldValue } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

type Rate = (uid:string, options:{scope:string;limit:number;windowSeconds:number})=>Promise<void>;
const text = (v:unknown) => typeof v === "string" ? v.trim() : "";
const validId = (id:string) => id && !id.includes("/") && id !== "." && id !== ".." && id.length <= 512;
const denied = () => new HttpsError("permission-denied","Only the original active tutor can review this examination.");

function fileMatches(e:FirebaseFirestore.DocumentData, field:string, school:string, uid:string) {
  const path = text(e[field+"FilePath"]);
  const url = text(e[field+"Url"]);
  if (!path && !url) return true;
  let linked = "";
  if (url.startsWith("private-storage:")) linked = url.slice("private-storage:".length);
  else if (url) {
    try {
      const u = new URL(url);
      const match = u.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
      if (u.origin !== "https://firebasestorage.googleapis.com" || !match ||
          decodeURIComponent(match[1]) !== getApp().options.storageBucket) return false;
      linked = decodeURIComponent(match[2]);
    } catch { return false; }
  }
  if (url && (!linked || (path && path !== linked))) return false;
  const parts = (path || linked).split("/");
  return parts.length === 6 && parts[0] === "tenants" && parts[1] === school &&
    parts[2] === "uploads" && parts[3] === uid && parts.every(x=>x && x!=="." && x!=="..");
}

// A declaration is evidence for manual review. It never grants access or edits a paper.
export function ownershipHandler(db:FirebaseFirestore.Firestore, rate:Rate) {
  return onCall({region:"us-central1"}, async request => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated","Sign in to continue.");
    const {examinationId:id, action, revision} = request.data ?? {};
    if (typeof id !== "string" || !validId(id) || !["preview","confirm","dispute"].includes(action))
      throw new HttpsError("invalid-argument","Invalid ownership review.");
    await rate(uid,{scope:"exam_ownership",limit:40,windowSeconds:60});
    return db.runTransaction(async tx => {
      const [profile,paper] = await Promise.all([tx.get(db.doc("users/"+uid)),tx.get(db.doc("examinations/"+id))]);
      const p = profile.data(), e = paper.data();
      if (!p || p.isActive !== true || p.role !== "tutor" || !e ||
          (e.ownerUserId || e.createdByUid) !== uid || (e.createdByUid && e.createdByUid !== uid)) throw denied();
      if (e.status !== "published" || e.tenantId || e.institutionId)
        throw new HttpsError("failed-precondition","This examination no longer needs review.");
      const school = text(p.institutionId || p.tenantId);
      const unit = text(e.courseUnitId || e.courseId);
      const course = validId(unit) ? await tx.get(db.doc("courses/"+unit)) : undefined;
      const c = course?.data();
      const tenant = validId(school) ? await tx.get(db.doc("tenants/"+school)) : undefined;
      const organization = tenant?.data();
      const institution = organization && ["trial","active"].includes(organization.status)
        ? text(organization.name) : "";
      const consistent = (v:unknown) => !v || v === school;
      const canConfirm = Boolean(validId(school) && institution && consistent(p.tenantId) && consistent(p.institutionId)
        && c && c.ownerUserId === uid && consistent(c.tenantId) && consistent(c.institutionId)
        && (!e.courseId || e.courseId === unit) && (!e.courseUnitId || e.courseUnitId === unit)
        && ["uploadedExam","uploadedMarkingGuide"].every(field => fileMatches(e,field,school,uid)));
      const versions = [paper,profile,course,tenant].map(s=>s?.updateTime ?
        [s.updateTime.seconds,s.updateTime.nanoseconds] : null);
      const key = createHash("sha256").update(JSON.stringify([uid,id,versions])).digest("hex");
      const ref = db.doc("examinationOwnershipReviews/"+key);
      const previous = (await tx.get(ref)).data();
      const view = {revision:key,title:text(e.title),course:canConfirm ? text(c?.title) || text(e.courseUnitTitle) : text(e.courseUnitTitle),
        institution:canConfirm ? institution : "",canConfirm,decision:previous?.decision ?? null};
      if (action === "preview") return view;
      if (revision !== key) throw new HttpsError("aborted","Review details have changed.");
      if (action === "confirm" && !canConfirm) throw new HttpsError("failed-precondition","Manual review required.");
      if (previous) {
        if (previous.decision !== action) throw new HttpsError("already-exists","A decision already exists.");
        return view;
      }
      tx.create(ref,{examinationId:id,tutorUid:uid,decision:action,revision:key,
        proposedInstitutionId:action==="confirm"?school:null,courseId:unit||null,
        examUpdateTime:paper.updateTime,createdAt:FieldValue.serverTimestamp(),status:"pending"});
      return {...view,decision:action};
    });
  });
}
