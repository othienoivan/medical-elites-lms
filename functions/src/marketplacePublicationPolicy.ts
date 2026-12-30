export type PublicationAction = "publish" | "unpublish" | "republish";
export type PublicationStatus = "draft" | "published" | "hidden";

/** All listing status changes pass through the trusted callable. */
export function marketplacePublicationTransition(
  role: string, platformRole: string, isOwner: boolean, status: string,
  action: PublicationAction, locked: boolean,
): PublicationStatus | null {
  const moderator = role === "admin" && ["super_admin", "platform_admin"].includes(platformRole);
  const owner = role === "tutor" && isOwner;
  if (moderator) {
    if (action === "unpublish" && status === "published") return "hidden";
    if (action === "republish" && ["hidden", "rejected", "archived", "submitted", "review"].includes(status)) return "published";
    return null;
  }
  if (!owner || locked || ["hidden", "rejected", "archived"].includes(status)) return null;
  if (action === "publish" && ["draft", "submitted", "review", "published"].includes(status)) return "published";
  if (action === "unpublish" && status === "published") return "draft";
  return null;
}

export function matchesMarketplaceCourseOwner(course: Record<string, unknown>, sellerId: string, product: Record<string, unknown>): boolean {
  const owner = [course.ownerUserId, course.createdByUid, course.createdBy, course.tutorId].includes(sellerId)
    || (Array.isArray(course.assignedTutorIds) && course.assignedTutorIds.includes(sellerId));
  return owner && ["institutionId", "tenantId"].every(key => !course[key] || !product[key] || course[key] === product[key]);
}
