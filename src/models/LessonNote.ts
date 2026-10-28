export type LessonNoteAccessMode = "view" | "download" | "both";

export type LessonNoteVersion = {
  id: string;
  title: string;
  description: string;
  version: string;
  fileName: string;
  filePath: string;
  downloadUrl: string;
  contentType: string;
  size: number;
  accessMode: LessonNoteAccessMode;
  published: boolean;
  uploadedAt: string;
  extractedText?: string;
};

export function parseLessonNoteVersions(value: unknown): LessonNoteVersion[] {
  if (Array.isArray(value)) return value as LessonNoteVersion[];
  if (typeof value !== "string" || !value.trim()) return [];

  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? (parsed as LessonNoteVersion[]) : [];
  } catch {
    return [];
  }
}

export function serializeLessonNoteVersions(versions: LessonNoteVersion[]): string {
  return JSON.stringify(versions);
}
