// A tri-state lookup prevents the legacy storage-metadata fallback from
// overriding an explicit denial on a versioned notes file.
export type LessonNoteAccess = "unmatched" | "allowed" | "denied";

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function versions(value: unknown): unknown[] {
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { return []; }
  }
  return Array.isArray(value) ? value : [];
}

export function lessonNoteAccess(
  lesson: Record<string, unknown>,
  filePath: string,
  disposition: "inline" | "attachment",
): LessonNoteAccess {
  const blocks = Array.isArray(lesson.blocks) ? lesson.blocks : [];
  let matched = false;
  for (const rawBlock of blocks) {
    const block = record(rawBlock);
    if (block?.type !== "notes") continue;
    for (const rawVersion of versions(record(block.metadata)?.noteVersions)) {
      const version = record(rawVersion);
      if (!version || version.filePath !== filePath) continue;
      matched = true;
      // A duplicate entry with a more restrictive policy must not be bypassed.
      if (lesson.isPublished !== true && lesson.published !== true) return "denied";
      if (version.published !== true) return "denied";
      if (version.accessMode !== "both" &&
          version.accessMode !== (disposition === "inline" ? "view" : "download")) return "denied";
    }
  }
  return matched ? "allowed" : "unmatched";
}
