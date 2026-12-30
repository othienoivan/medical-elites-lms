import { createHash } from "node:crypto";
import { getFirestore, FieldValue, type DocumentData, type DocumentSnapshot } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { creditStudyInterval, completionSummary } from "./studyTimePolicy";

const options = { region: "us-central1", timeoutSeconds: 60 } as const;
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && !!v.trim()) : [];
const str = (value: unknown) => typeof value === "string" ? value.trim() : "";
const id = (value: unknown) => {
  const result = str(value);
  if (!result || result.length > 200 || result.includes("/") || result === "." || result === "..") throw new HttpsError("invalid-argument", "Invalid resource ID.");
  return result;
};
const fields = (data: DocumentData, keys: string[]) => keys.flatMap(k => [...strings(data[k]), str(data[k])]).filter(Boolean);
const courseFields = ["courseUnitId", "courseId", "courseUnitIds", "courseIds", "assignedCourseUnitIds"];
const activeEnrollment = (data: DocumentData) => {
  const status = str(data.status).toLowerCase();
  if (["withdrawn", "transferred", "deleted", "cancelled", "rejected", "suspended", "inactive"].includes(status)) return false;
  return data.active === true || ["active", "approved", "enrolled", "accepted", "completed"].includes(status)
    || ((!status || status === "pending") && data.approvalStatus === "approved");
};
const published = (data: DocumentData) => data.published === true || data.isPublished === true;
const publishedModule = (data: DocumentData) => [data.published, data.isPublished, data.status, data.publicationStatus].some(value => value === true || ["true", "published", "active", "live", "yes", "1"].includes(str(String(value ?? "")).toLowerCase()));
const owns = (data: DocumentData, uid: string) => fields(data, ["ownerUserId", "createdByUid", "createdBy", "tutorId", "assignedTutorIds"]).includes(uid);
const sameScope = (a: DocumentData, b: DocumentData) => ["institutionId", "tenantId"].every(k => !str(a[k]) || !str(b[k]) || a[k] === b[k]);
const title = (data: DocumentData, fallback: string) => str(data.title) || str(data.name) || fallback;
const order = (data: DocumentData) => Number(data.order ?? data.lessonNumber ?? data.position ?? 0) || 0;

async function profile(uid: string | undefined, role: string) {
  if (!uid) throw new HttpsError("unauthenticated", "Please sign in.");
  const row = await getFirestore().doc(`users/${uid}`).get();
  const data = row.data() ?? {};
  if (data.role !== role || data.isActive === false) throw new HttpsError("permission-denied", "This account cannot access learning analytics.");
  return data;
}
async function rateLimit(uid: string, operation: string, maximum: number) {
  const db = getFirestore();
  const bucket = Math.floor(Date.now() / 60_000);
  const key = createHash("sha256").update(JSON.stringify([uid, operation, bucket])).digest("hex");
  const ref = db.doc(`functionRateLimits/learning_${key}`);
  await db.runTransaction(async transaction => {
    const current = await transaction.get(ref);
    const count = Number(current.get("count")) || 0;
    if (count >= maximum) throw new HttpsError("resource-exhausted", "Please wait before requesting more learning analytics.");
    transaction.set(ref, { uid, scope: operation, bucket, count: count + 1, expiresAt: new Date((bucket + 2) * 60_000), updatedAt: FieldValue.serverTimestamp() });
  });
}
async function course(idValue: string) {
  const db = getFirestore();
  let doc: DocumentSnapshot = await db.doc(`courses/${idValue}`).get();
  if (!doc.exists) doc = await db.doc(`courseUnits/${idValue}`).get();
  if (!doc.exists) {
    const q = await db.collection("courses").where("courseId", "==", idValue).limit(2).get();
    if (q.size === 1) doc = q.docs[0];
  }
  if (!doc.exists) throw new HttpsError("not-found", "Course unit not found.");
  const data = doc.data() ?? {};
  const candidates = [...new Set(fields(data, ["id", "courseId", "courseUnitId", "canonicalCourseUnitId", "legacyCourseUnitId", "sourceCourseUnitId", "aliases", "legacyIds"]))].filter(alias => alias !== doc.id && !alias.includes("/") && alias !== "." && alias !== ".." && alias.length <= 200).slice(0, 20);
  // An alias cannot override a distinct course document (including another institution's course).
  const aliasDocs = await Promise.all(candidates.map(async alias => {
    const [primary, legacy] = await Promise.all([db.doc(`courses/${alias}`).get(), db.doc(`courseUnits/${alias}`).get()]);
    return primary.exists || legacy.exists ? null : alias;
  }));
  const aliases = [doc.id, ...aliasDocs.filter((alias): alias is string => alias !== null)];
  return { id: doc.id, data, aliases };
}
type Course = Awaited<ReturnType<typeof course>>;
async function lookupStudents(uid: string) {
  const db = getFirestore();
  const [direct, linked] = await Promise.all([db.doc(`students/${uid}`).get(), db.collection("students").where("authUid", "==", uid).get()]);
  return [...new Map([direct, ...linked.docs].filter(row => row.exists).map(row => [row.id, row])).values()];
}
async function studentContext(uid: string, user: DocumentData) {
  const db = getFirestore();
  const students = await lookupStudents(uid);
  const queries = ["enrollments"].flatMap(collection =>
    ["userId", "studentAuthUid", "studentId"].flatMap(key => (key === "studentId" ? [...new Set([uid, ...students.map(s => s.id)])] : [uid])
      .map(value => db.collection(collection).where(key, "==", value).get())));
  const enrollments = [...new Map((await Promise.all(queries)).flatMap(q => q.docs).map(row => [row.ref.path, row.data()])).values()].filter(activeEnrollment);
  // Link claims are student-writable. Trust course assignments from the actual link, never from claim payloads.
  const claims = await db.collection("registrationLinkEnrollments").where("studentAuthUid", "==", uid).get();
  for (const claim of claims.docs) {
    const code = str(claim.get("registrationLinkCode"));
    if (!code || code.includes("/") || claim.id !== `${code}_${uid}` || !activeEnrollment(claim.data())) continue;
    const link = await db.doc(`registrationLinks/${code}`).get();
    if (!link.exists || !sameScope(claim.data(), link.data()!)) continue;
    enrollments.push({ ...link.data(), status: claim.get("status"), institutionId: link.get("institutionId") ?? null });
  }
  return { user, students: students.map(s => s.data() ?? {}), enrollments };
}
type Context = Awaited<ReturnType<typeof studentContext>>;
async function access(uid: string, ctx: Context, c: Course) {
  const matches = (record: DocumentData) => sameScope(record, c.data) && fields(record, courseFields).some(v => c.aliases.includes(v));
  const enrollment = ctx.enrollments.filter(matches);
  if (enrollment.length || [ctx.user, ...ctx.students].some(matches)) return true;
  const db = getFirestore();
  const entitlements = await Promise.all(c.aliases.filter(a => !a.includes("/")).map(a => db.doc(`marketplaceCourseAccess/${uid}_${a}`).get()));
  return entitlements.some(row => row.get("customerUid") === uid && row.get("status") === "active" && c.aliases.includes(row.get("courseUnitId")));
}
function completedFor(ctx: Context, c: Course) {
  return new Set(ctx.enrollments.filter(e => sameScope(e, c.data) && fields(e, courseFields).some(v => c.aliases.includes(v))).flatMap(e => strings(e.completedLessons)));
}
async function curriculum(c: Course) {
  const db = getFirestore();
  const modules = [...new Map((await Promise.all(c.aliases.flatMap(alias => ["courseUnitId", "courseId"].map(key => db.collection("modules").where(key, "==", alias).get()))))
    .flatMap(q => q.docs).map(row => [row.id, row])).values()].filter(row => sameScope(row.data(), c.data) && publishedModule(row.data()));
  return (await Promise.all(modules.map(async module => {
    const lessons = await db.collection("lessons").where("moduleId", "==", module.id).get();
    return { id: module.id, title: title(module.data(), "Module"), order: order(module.data()), lessons: lessons.docs
      .filter(row => published(row.data()) && sameScope(row.data(), c.data))
      .map(row => ({ id: row.id, title: title(row.data(), "Lesson"), order: order(row.data()) }))
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)) };
  }))).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export const recordLessonStudyTime = onCall(options, async request => {
  const uid = request.auth?.uid;
  const user = await profile(uid, "student");
  const studentUid = uid!;
  const lessonId = id(request.data?.lessonId);
  const now = Date.now();
  if (!creditStudyInterval(request.data?.startMs, request.data?.endMs, now, 0)) throw new HttpsError("invalid-argument", "Invalid or expired study interval.");
  await rateLimit(studentUid, "recordLessonStudyTime", 30);
  const db = getFirestore();
  const lesson = await db.doc(`lessons/${lessonId}`).get();
  if (!lesson.exists || !published(lesson.data()!)) throw new HttpsError("permission-denied", "Lesson is not available.");
  const moduleId = id(lesson.get("moduleId"));
  const module = await db.doc(`modules/${moduleId}`).get();
  if (!module.exists || !publishedModule(module.data()!)) throw new HttpsError("permission-denied", "Module is not available.");
  const c = await course(id(module.get("courseUnitId") || module.get("courseId")));
  const ctx = await studentContext(studentUid, user);
  if (!sameScope(lesson.data()!, c.data) || !sameScope(module.data()!, c.data) || !await access(studentUid, ctx, c)) throw new HttpsError("permission-denied", "You cannot access this lesson.");
  const lessons = await db.collection("lessons").where("moduleId", "==", moduleId).get();
  const ordered = lessons.docs.filter(row => published(row.data()) && sameScope(row.data(), c.data)).sort((a, b) => Number(a.get("order") ?? 0) - Number(b.get("order") ?? 0) || a.id.localeCompare(b.id));
  const index = ordered.findIndex(row => row.id === lessonId);
  const completed = completedFor(ctx, c);
  const manuallyUnlocked = ctx.enrollments.filter(e => sameScope(e, c.data) && fields(e, courseFields).some(v => c.aliases.includes(v))).some(e => strings(e.manualUnlockedLessons).includes(lessonId));
  if (index < 0 || (index > 0 && !completed.has(ordered[index - 1].id) && !manuallyUnlocked && !completed.has(lessonId))) throw new HttpsError("permission-denied", "This lesson is locked.");
  const cursor = db.doc(`studentStudyCursors/${studentUid}`);
  const record = db.collection("studentLessonStudy").doc(createHash("sha256").update(JSON.stringify([studentUid, c.id, moduleId, lessonId])).digest("hex"));
  return db.runTransaction(async transaction => {
    const previous = await transaction.get(cursor);
    const interval = creditStudyInterval(request.data.startMs, request.data.endMs, now, Number(previous.get("endMs")) || 0);
    if (!interval || !interval.milliseconds) return { creditedMs: 0 };
    transaction.set(cursor, { endMs: interval.end, updatedAt: FieldValue.serverTimestamp() });
    transaction.set(record, { uid: studentUid, courseUnitId: c.id, moduleId, lessonId, institutionId: str(c.data.institutionId) || null, tenantId: str(c.data.tenantId) || null,
      activeMs: FieldValue.increment(interval.milliseconds), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { creditedMs: interval.milliseconds };
  });
});

export const getStudentCourseProgress = onCall(options, async request => {
  const uid = request.auth?.uid;
  const user = await profile(uid, "student");
  const ids = request.data?.courseUnitIds;
  if (!Array.isArray(ids) || ids.length > 20) throw new HttpsError("invalid-argument", "Request at most 20 course units.");
  await rateLimit(uid!, "getStudentCourseProgress", 20);
  const ctx = await studentContext(uid!, user);
  return { courses: await Promise.all([...new Set(ids.map(id))].map(async requestedId => {
    try {
      const c = await course(requestedId);
      if (!await access(uid!, ctx, c)) return { courseUnitId: requestedId, unavailable: true };
      const modules = await curriculum(c);
      return { courseUnitId: requestedId, ...completionSummary(modules.flatMap(m => m.lessons.map(l => l.id)), completedFor(ctx, c)) };
    } catch (error) {
      if (error instanceof HttpsError && error.code === "not-found") return { courseUnitId: requestedId, unavailable: true };
      throw error;
    }
  })) };
});

export const getTutorLearningAnalytics = onCall(options, async request => {
  const uid = request.auth?.uid;
  const user = await profile(uid, "tutor");
  await rateLimit(uid!, "getTutorLearningAnalytics", 6);
  const c = await course(id(request.data?.courseUnitId));
  if (!owns(c.data, uid!) || !sameScope(user, c.data)) throw new HttpsError("permission-denied", "You can only report on course units assigned to you.");
  const db = getFirestore();
  const modules = await curriculum(c);
  const records = await db.collection("studentLessonStudy").where("courseUnitId", "==", c.id).get();
  const valid = records.docs.filter(row => sameScope(row.data(), c.data));
  const byUid = new Map<string, Map<string, number>>();
  for (const row of valid) {
    const data = row.data();
    if (!str(data.uid) || str(data.uid).includes("/") || typeof data.activeMs !== "number" || !Number.isFinite(data.activeMs) || data.activeMs < 0) continue;
    const map = byUid.get(data.uid) ?? new Map<string, number>();
    const key = JSON.stringify([data.moduleId, data.lessonId]);
    map.set(key, (map.get(key) ?? 0) + data.activeMs);
    byUid.set(data.uid, map);
  }
  // Include explicitly enrolled students with zero recorded time, plus learners with study records.
  const enrollmentQueries = c.aliases.flatMap(alias => ["enrollments"].flatMap(collection =>
    courseFields.map(key => db.collection(collection).where(key, key.endsWith("Ids") ? "array-contains" : "==", alias).get())));
  for (const row of (await Promise.all(enrollmentQueries)).flatMap(q => q.docs)) {
    const data = row.data();
    const studentUid = str(data.studentAuthUid) || str(data.userId);
    if (studentUid && !studentUid.includes("/") && activeEnrollment(data) && sameScope(data, c.data) && !byUid.has(studentUid)) byUid.set(studentUid, new Map());
  }
  const students = [];
  const entries = [...byUid.entries()];
  for (let offset = 0; offset < entries.length; offset += 15) {
    const batch = await Promise.all(entries.slice(offset, offset + 15).map(async ([studentUid, time]) => {
      const userDoc = await db.doc(`users/${id(studentUid)}`).get();
      const student = userDoc.data() ?? {};
      if (student.role !== "student" || student.isActive === false || !sameScope(student, c.data)) return null;
      const ctx = await studentContext(studentUid, student);
      if (!await access(studentUid, ctx, c)) return null;
      const completed = completedFor(ctx, c);
      const results = modules.map(m => {
        const lessons = m.lessons.map(l => ({ id: l.id, title: l.title, activeMs: time.get(JSON.stringify([m.id, l.id])) ?? 0, completed: completed.has(l.id) }));
        return { id: m.id, title: m.title, activeMs: lessons.reduce((sum, l) => sum + l.activeMs, 0), lessons };
      });
      return { uid: studentUid, name: str(student.fullName) || str(student.displayName) || studentUid, activeMs: results.reduce((sum, m) => sum + m.activeMs, 0),
        ...completionSummary(modules.flatMap(m => m.lessons.map(l => l.id)), completed), modules: results };
    }));
    students.push(...batch.filter(row => row !== null));
  }
  return { students: students.sort((a, b) => a!.name.localeCompare(b!.name)) };
});
