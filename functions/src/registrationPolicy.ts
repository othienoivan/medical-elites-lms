type Data = Record<string, unknown>;
const text = (v: unknown) => typeof v === "string" ? v.trim() : "";
export function registrationApproval(existing: unknown, needsApproval: boolean, conflict: boolean, decision?: "approved" | "rejected"): "approved" | "pending" | "rejected" {
  if (existing === "approved" || existing === "rejected") return existing;
  if (existing === "pending") return decision ?? "pending";
  return needsApproval || conflict ? "pending" : "approved";
}
export function registrationOwner(link: Data, creator: Data, creatorUid: string) {
  if (creator.isActive === false || link.createdByUid !== creatorUid) return null;
  if (creator.role === "tutor" && (!link.ownerRole || link.ownerRole === "tutor") && (!link.tutorId || link.tutorId === creatorUid)) return { tutorOwned: true, tutorId: creatorUid };
  if (creator.role === "admin" && link.ownerRole === "admin" && text(creator.institutionId) && creator.institutionId === link.institutionId) return { tutorOwned: false, tutorId: text(link.tutorId) };
  return null;
}
export function preserveCanonical(existing: Data, incoming: Data): Data {
  const result = { ...incoming };
  for (const key of ["ownerUserId", "createdByUid", "registeredByRole", "institutionId", "institutionName", "programmeId", "programmeTitle", "academicYear", "yearOfStudy", "semester", "registrationLinkId", "studentGroupId", "studentRecordId"]) {
    if (existing[key] !== undefined && existing[key] !== null && existing[key] !== "") result[key] = existing[key];
  }
  return result;
}
