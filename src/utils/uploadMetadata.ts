/** Preserve caller-specific metadata without allowing it to overwrite upload identity. */
export function buildUploadMetadata(input: {
  uploaderUid: string;
  uploadFolder: string;
  originalFileName: string;
  storageReservationId: string;
  tenantId: string | null;
  customMetadata?: Record<string, string>;
}): Record<string, string> {
  const { uploaderUid, uploadFolder, originalFileName, storageReservationId, tenantId } = input;
  const reserved = new Set(["uploaderUid", "uploadFolder", "originalFileName", "storageReservationId", "tenantId"]);
  // Firebase download tokens are managed by Storage, never supplied by callers.
  reserved.add("firebaseStorageDownloadTokens");
  const metadata = Object.fromEntries(Object.entries(input.customMetadata ?? {}).filter(([key]) => !reserved.has(key)));
  return { ...metadata, uploaderUid, uploadFolder, originalFileName, storageReservationId, ...(tenantId ? { tenantId } : {}) };
}
