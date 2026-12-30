import { useEffect, useState, type ReactNode } from "react";
import type { LessonBlock } from "../../models/LessonBlock";
import InteractiveQuestion from "./InteractiveQuestion";
import { Download, FileDown, FileText } from "lucide-react";
import Button from "../ui/Button";
import { getLessonResourceAccessUrl } from "../../firebase/lessonResourceAccess";
import { parseLessonNoteVersions, type LessonNoteVersion } from "../../models/LessonNote";

type Props = {
  blocks: LessonBlock[];
  lessonId?: string;
  courseUnitId?: string;
};

export default function LessonViewer({ blocks, lessonId, courseUnitId }: Props) {
  if (blocks.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
        No lesson content has been added yet.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {blocks.map((block) => (
        <section key={block.id}>
          {block.type === "heading" && (
            <h2 className="text-3xl font-bold text-slate-950">
              {block.title}
            </h2>
          )}

          {block.type === "objective" && (
            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
              <p className="font-semibold text-blue-800">Learning Objectives</p>
              <ol className="mt-3 list-decimal space-y-2 pl-6 text-slate-700">
                {(block.content || "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean).map((item, index) => (
                  <li key={`${block.id}-objective-${index}`}>{item}</li>
                ))}
              </ol>
            </div>
          )}

          {block.type === "richtext" && (
            <div
              className="prose max-w-none leading-8 text-slate-700"
              dangerouslySetInnerHTML={{ __html: block.content || "" }}
            />
          )}

          {block.type === "html5" && (block.content || block.url) && (
            <SecureHtmlLessonFrame
              block={block}
              lessonId={lessonId}
              courseUnitId={courseUnitId}
            />
          )}

          {block.type === "image" && block.url && (
            <figure className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <img
                src={block.url}
                alt={block.title || "Lesson image"}
                className="max-h-[500px] w-full object-contain"
              />

              {block.title && (
                <figcaption className="border-t bg-slate-50 p-4 text-sm text-slate-600">
                  {block.title}
                </figcaption>
              )}
            </figure>
          )}

          {block.type === "video" && block.url && (
            <div>
              {block.title && (
                <h3 className="mb-3 text-xl font-bold text-slate-950">
                  {block.title}
                </h3>
              )}

              <div className="aspect-video overflow-hidden rounded-2xl border border-slate-200 bg-black">
                <video
                  src={block.url}
                  controls
                  preload="metadata"
                  playsInline
                  className="h-full w-full bg-black"
                >
                  Your browser does not support HTML5 video playback.
                </video>
              </div>
            </div>
          )}

          {block.type === "youtube" && block.url && (
            <div>
              {block.title && (
                <h3 className="mb-3 text-xl font-bold text-slate-950">
                  {block.title}
                </h3>
              )}

              <div className="aspect-video overflow-hidden rounded-2xl border border-slate-200 bg-black">
                <iframe
                  src={toYouTubeEmbedUrl(block.url)}
                  title={block.title || "YouTube video"}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            </div>
          )}

          {block.type === "pdf" && block.url && (
            <DownloadAttachment
              url={block.url}
              title={block.title || block.metadata?.fileName || "PDF resource"}
              fileName={block.metadata?.fileName as string | undefined}
              fileType="PDF document"
              fileSize={block.metadata?.size as number | undefined}
              icon={<FileText className="text-red-600" size={44} />}
              filePath={block.metadata?.filePath as string | undefined}
              lessonId={lessonId}
              courseUnitId={courseUnitId}
            />
          )}

          {block.type === "powerpoint" && block.url && (
            <DownloadAttachment
              url={block.url}
              title={block.title || block.metadata?.fileName || "PowerPoint presentation"}
              fileName={block.metadata?.fileName as string | undefined}
              fileType="PowerPoint presentation"
              fileSize={block.metadata?.size as number | undefined}
              icon={<FileDown className="text-orange-600" size={44} />}
              buttonLabel="Download PowerPoint"
              note="Browser preview has been disabled."
              filePath={block.metadata?.filePath as string | undefined}
              lessonId={lessonId}
              courseUnitId={courseUnitId}
            />
          )}

          {block.type === "document" && block.url && (
            <DownloadAttachment
              url={block.url}
              title={block.title || block.metadata?.fileName || "Word document"}
              fileName={block.metadata?.fileName as string | undefined}
              fileType="Word document"
              fileSize={block.metadata?.size as number | undefined}
              icon={<FileText className="text-blue-700" size={44} />}
              buttonLabel="Download Word Document"
              note="Browser preview has been disabled. Download the original document to read it."
              filePath={block.metadata?.filePath as string | undefined}
              lessonId={lessonId}
              courseUnitId={courseUnitId}
            />
          )}

          {block.type === "notes" && (
            <VersionedNotesViewer
              versions={parseLessonNoteVersions(block.metadata?.noteVersions).filter((item) => item.published)}
              lessonId={lessonId}
              courseUnitId={courseUnitId}
            />
          )}

          {block.type === "clinical-case" && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
              <h3 className="text-2xl font-bold text-amber-900">
                {block.title || "Clinical Case"}
              </h3>

              <div className="mt-5 space-y-4">
                <ClinicalCaseField
                  label="Chief Complaint"
                  value={block.metadata?.chiefComplaint as string}
                />
                <ClinicalCaseField
                  label="History of Presenting Illness"
                  value={block.metadata?.history as string}
                />
                <ClinicalCaseField
                  label="Physical Examination"
                  value={block.metadata?.examination as string}
                />
                <ClinicalCaseField
                  label="Investigations"
                  value={block.metadata?.investigations as string}
                />
                <ClinicalCaseField
                  label="Diagnosis"
                  value={block.metadata?.diagnosis as string}
                />
                <ClinicalCaseField
                  label="Management"
                  value={block.metadata?.management as string}
                />
                <ClinicalCaseField
                  label="Learning Points"
                  value={block.metadata?.learningPoints as string}
                />

                {block.content && (
                  <ClinicalCaseField
                    label="Additional Notes"
                    value={block.content}
                  />
                )}
              </div>
            </div>
          )}

          {block.type === "drug-table" && (
            <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-white">
              <div className="bg-emerald-50 p-6">
                <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
                  Drug Table
                </p>

                <h3 className="mt-1 text-2xl font-bold text-emerald-950">
                  {block.title ||
                    (block.metadata?.drugName as string) ||
                    "Drug Information"}
                </h3>
              </div>

              <div className="grid gap-4 p-6 md:grid-cols-2">
                <DrugField
                  label="Drug Name"
                  value={block.metadata?.drugName as string}
                />
                <DrugField
                  label="Generic Name"
                  value={block.metadata?.genericName as string}
                />
                <DrugField
                  label="Drug Class"
                  value={block.metadata?.drugClass as string}
                />
                <DrugField
                  label="Indication"
                  value={block.metadata?.indication as string}
                />
                <DrugField label="Dose" value={block.metadata?.dose as string} />
                <DrugField
                  label="Route"
                  value={block.metadata?.route as string}
                />
                <DrugField
                  label="Frequency"
                  value={block.metadata?.frequency as string}
                />
                <DrugField
                  label="Duration"
                  value={block.metadata?.duration as string}
                />
              </div>

              <div className="space-y-4 border-t border-emerald-100 bg-slate-50 p-6">
                <DrugField
                  label="Contraindications"
                  value={block.metadata?.contraindications as string}
                />
                <DrugField
                  label="Side Effects"
                  value={block.metadata?.sideEffects as string}
                />
                <DrugField
                  label="Precautions"
                  value={block.metadata?.precautions as string}
                />
                <DrugField
                  label="Drug Interactions"
                  value={block.metadata?.interactions as string}
                />
                <DrugField
                  label="Monitoring"
                  value={block.metadata?.monitoring as string}
                />
                <DrugField
                  label="Additional Notes"
                  value={block.metadata?.notes as string}
                />

                {block.content && (
                  <DrugField label="Summary" value={block.content} />
                )}
              </div>
            </div>
          )}

          {block.type === "osce-station" && (
            <div className="overflow-hidden rounded-2xl border border-indigo-200 bg-white">
              <div className="bg-indigo-50 p-6">
                <p className="text-sm font-semibold uppercase tracking-wide text-indigo-700">
                  OSCE Station
                </p>

                <h3 className="mt-1 text-2xl font-bold text-indigo-950">
                  {block.title ||
                    (block.metadata?.osceStation as string) ||
                    "OSCE Station"}
                </h3>

                {block.metadata?.timeAllowed && (
                  <p className="mt-2 text-sm font-semibold text-indigo-700">
                    Time Allowed: {block.metadata.timeAllowed as string}
                  </p>
                )}
              </div>

              <div className="space-y-4 p-6">
                <OsceField
                  label="Station Name"
                  value={block.metadata?.osceStation as string}
                />
                <OsceField
                  label="Candidate Instructions"
                  value={block.metadata?.stationInstructions as string}
                />
                <OsceField
                  label="Equipment Required"
                  value={block.metadata?.equipment as string}
                />
                <OsceField
                  label="Examiner Checklist"
                  value={block.metadata?.examinerChecklist as string}
                />
                <OsceField
                  label="Marking Guide"
                  value={block.metadata?.markingGuide as string}
                />
                <OsceField
                  label="Model Answer"
                  value={block.metadata?.modelAnswer as string}
                />

                {block.content && (
                  <OsceField label="Additional Notes" value={block.content} />
                )}
              </div>
            </div>
          )}

          {block.type === "question" && (
            <InteractiveQuestion block={block} />
          )}

          {block.type === "knowledge-check" && (
            <div className="rounded-2xl border border-purple-200 bg-purple-50 p-6">
              <h3 className="text-xl font-bold text-purple-900">
                Knowledge Check
              </h3>
              <p className="mt-3 whitespace-pre-line leading-8 text-slate-700">
                {block.content}
              </p>
            </div>
          )}

          {["quiz", "assignment"].includes(block.type) && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 className="text-xl font-bold capitalize text-slate-950">
                {block.type.replace("-", " ")}
              </h3>
              <p className="mt-3 whitespace-pre-line leading-8 text-slate-700">
                {block.content}
              </p>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

function ClinicalCaseField({
  label,
  value,
}: {
  label: string;
  value?: string;
}) {
  if (!value) return null;

  return (
    <div className="rounded-xl border border-amber-100 bg-white p-4">
      <p className="font-bold text-amber-900">{label}</p>
      <p className="mt-2 whitespace-pre-line leading-7 text-slate-700">
        {value}
      </p>
    </div>
  );
}

function DrugField({ label, value }: { label: string; value?: string }) {
  if (!value) return null;

  return (
    <div className="rounded-xl border border-emerald-100 bg-white p-4">
      <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">
        {label}
      </p>
      <p className="mt-2 whitespace-pre-line leading-7 text-slate-700">
        {value}
      </p>
    </div>
  );
}

function OsceField({ label, value }: { label: string; value?: string }) {
  if (!value) return null;

  return (
    <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4">
      <p className="text-sm font-bold uppercase tracking-wide text-indigo-800">
        {label}
      </p>
      <p className="mt-2 whitespace-pre-line leading-7 text-slate-700">
        {value}
      </p>
    </div>
  );
}

function SecureHtmlLessonFrame({
  block,
  lessonId,
  courseUnitId,
}: {
  block: LessonBlock;
  lessonId?: string;
  courseUnitId?: string;
}) {
  const filePath = block.metadata?.filePath as string | undefined;
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(filePath ? null : block.url || null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!filePath) {
      setResolvedUrl(block.url || null);
      return () => { cancelled = true; };
    }
    setResolvedUrl(null);
    setError("");
    void getLessonResourceAccessUrl({ filePath, lessonId, courseUnitId, disposition: "inline" })
      .then((url) => { if (!cancelled) setResolvedUrl(url); })
      .catch((caught) => {
        console.error("Unable to authorize HTML lesson resource:", caught);
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Unable to open this HTML lesson.");
      });
    return () => { cancelled = true; };
  }, [block.url, courseUnitId, filePath, lessonId]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {block.title && <h3 className="border-b p-4 text-xl font-bold text-slate-950">{block.title}</h3>}
      {error ? (
        <div className="p-6 text-sm text-red-700">{error}</div>
      ) : resolvedUrl || block.content ? (
        <iframe
          title={block.title || "Interactive HTML5 lesson"}
          {...(resolvedUrl ? { src: resolvedUrl } : { srcDoc: block.content || "" })}
          sandbox="allow-scripts allow-forms allow-modals allow-popups allow-presentation allow-downloads"
          allow="fullscreen; autoplay"
          allowFullScreen
          className="min-h-[640px] w-full bg-white"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="p-6 text-sm text-slate-500">Authorizing interactive lesson…</div>
      )}
    </div>
  );
}

function formatFileSize(size?: number): string | null {
  if (!size || size <= 0) return null;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function VersionedNotesViewer({
  versions,
  lessonId,
  courseUnitId,
}: {
  versions: LessonNoteVersion[];
  lessonId?: string;
  courseUnitId?: string;
}) {
  const [openVersionId, setOpenVersionId] = useState<string | null>(null);
  const [viewResult, setViewResult] = useState<{ id: string; url?: string; error?: string } | null>(null);
  const [downloading, setDownloading] = useState<Record<string, boolean>>({});
  const [downloadErrors, setDownloadErrors] = useState<Record<string, string>>({});
  const selected = versions.find((item) => item.id === openVersionId);
  const viewUrl = viewResult?.id === selected?.id ? viewResult?.url : undefined;
  const viewError = viewResult?.id === selected?.id ? viewResult?.error : undefined;

  useEffect(() => {
    let active = true;
    if (!selected) return () => { active = false; };
    const version = selected;
    if (version.accessMode !== "view" && version.accessMode !== "both") return () => { active = false; };

    async function resolveViewUrl() {
      try {
        const isPdf = version.contentType === "application/pdf" || version.fileName.toLowerCase().endsWith(".pdf");
        if (isPdf && version.filePath) {
          const url = await getLessonResourceAccessUrl({
            filePath: version.filePath,
            lessonId,
            courseUnitId,
            disposition: "inline",
            fileName: version.fileName,
          });
          if (active) setViewResult({ id: version.id, url });
        }
        // Office documents continue to use their uploaded readable text.
      } catch (error) {
        console.error("Notes preview authorization failed:", error);
        if (active) setViewResult({ id: version.id, error: notesAccessError(error, "open") });
      }
    }

    void resolveViewUrl();
    return () => { active = false; };
  }, [courseUnitId, lessonId, selected]);

  async function downloadVersion(item: LessonNoteVersion) {
    setDownloading((current) => ({ ...current, [item.id]: true }));
    setDownloadErrors((current) => ({ ...current, [item.id]: "" }));
    try {
      await downloadFile({
        url: item.downloadUrl,
        fileName: item.fileName,
        filePath: item.filePath,
        lessonId,
        courseUnitId,
      });
    } catch (error) {
      console.error("Notes download failed:", error);
      setDownloadErrors((current) => ({ ...current, [item.id]: notesAccessError(error, "download") }));
    } finally {
      setDownloading((current) => ({ ...current, [item.id]: false }));
    }
  }

  if (versions.length === 0) return null;

  return (
    <div className="space-y-4 rounded-2xl border border-blue-100 bg-blue-50 p-5">
      <div>
        <h3 className="text-xl font-bold text-blue-950">Lesson Notes</h3>
        <p className="mt-1 text-sm text-blue-800">Published notes and earlier versions made available by your tutor.</p>
      </div>
      {[...versions].reverse().map((item, index) => {
        const canView = item.accessMode === "view" || item.accessMode === "both";
        const canDownload = item.accessMode === "download" || item.accessMode === "both";
        return (
          <article key={item.id} className="rounded-xl border border-blue-100 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-bold text-slate-950">{item.title}</h4>
                  <span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-bold text-blue-800">Version {item.version}</span>
                  {index === 0 && <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-800">Latest</span>}
                </div>
                <p className="mt-2 text-sm text-slate-600">{item.description}</p>
                <p className="mt-1 text-xs text-slate-500">{item.fileName}{formatFileSize(item.size) ? ` · ${formatFileSize(item.size)}` : ""}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canView && (
                  <Button variant="outline" onClick={() => { setViewResult(null); setOpenVersionId(openVersionId === item.id ? null : item.id); }}>
                    {openVersionId === item.id ? "Close notes" : "View online"}
                  </Button>
                )}
                {canDownload && (
                  <Button disabled={!!downloading[item.id]} aria-busy={!!downloading[item.id]} onClick={() => void downloadVersion(item)}>
                    <Download size={18} /> {downloading[item.id] ? "Preparing download…" : "Download"}
                  </Button>
                )}
              </div>
            </div>
            {downloadErrors[item.id] && <p role="alert" className="mt-3 text-sm text-red-700">{downloadErrors[item.id]}</p>}
            {openVersionId === item.id && canView && (
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                {viewError ? <p role="alert" className="p-5 text-sm text-red-700">{viewError}</p> : viewUrl ? (
                  <iframe title={`${item.title} version ${item.version}`} src={viewUrl} className="min-h-[680px] w-full bg-white" allow="fullscreen" />
                ) : (item.contentType === "application/pdf" || item.fileName.toLowerCase().endsWith(".pdf")) && item.filePath ? (
                  <p role="status" className="p-5 text-sm text-slate-700">Preparing secure preview…</p>
                ) : item.extractedText ? (
                  <div className="max-h-[680px] overflow-y-auto bg-white p-6 sm:p-8">
                    <div className="mx-auto max-w-4xl space-y-4">
                      {item.extractedText.split(/\n+/).map((paragraph, paragraphIndex) => (
                        <p key={`${item.id}-paragraph-${paragraphIndex}`} className="whitespace-pre-wrap leading-7 text-slate-800">{paragraph}</p>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-5 text-sm text-amber-900">
                    Online preview is unavailable for this older Office file. Ask the tutor to replace it with a PDF, .docx or .pptx version, or use the download option if enabled.
                  </div>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function notesAccessError(error: unknown, action: "open" | "download"): string {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (code.endsWith("unauthenticated")) return "Your session has expired. Sign in again and retry.";
  if (code.endsWith("permission-denied")) return "This notes version could not be authorized. Check your course access or contact your tutor.";
  if (code.endsWith("not-found")) return "This notes file is no longer available. Ask your tutor to replace it.";
  return `Unable to ${action} this notes version. Please retry or contact your tutor.`;
}

async function downloadFile({
  url,
  fileName,
  filePath,
  lessonId,
  courseUnitId,
}: {
  url: string;
  fileName: string;
  filePath?: string;
  lessonId?: string;
  courseUnitId?: string;
}): Promise<void> {
  const resolvedUrl = filePath
    ? await getLessonResourceAccessUrl({
        filePath,
        lessonId,
        courseUnitId,
        disposition: "attachment",
        fileName,
      })
    : url;

  const anchor = document.createElement("a");
  anchor.href = resolvedUrl;
  anchor.rel = "noopener noreferrer";
  anchor.target = "_blank";
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function DownloadAttachment({
  url,
  title,
  fileName,
  fileType,
  fileSize,
  icon,
  buttonLabel = "Download",
  note,
  filePath,
  lessonId,
  courseUnitId,
}: {
  url: string;
  title: string;
  fileName?: string;
  fileType: string;
  fileSize?: number;
  icon: ReactNode;
  buttonLabel?: string;
  note?: string;
  filePath?: string;
  lessonId?: string;
  courseUnitId?: string;
}) {
  const resolvedName = fileName || title;
  const sizeLabel = formatFileSize(fileSize);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
      <div className="mx-auto w-fit">{icon}</div>
      <h3 className="mt-4 text-xl font-bold text-slate-950">{title}</h3>
      <div className="mt-2 space-y-1 text-sm text-slate-600">
        <p>{resolvedName}</p>
        <p>{fileType}{sizeLabel ? ` • ${sizeLabel}` : ""}</p>
        {note && <p>{note}</p>}
      </div>
      <Button
        className="mt-5"
        onClick={() => void downloadFile({
          url,
          fileName: resolvedName,
          filePath,
          lessonId,
          courseUnitId,
        }).catch((error) => {
          console.error("File download failed:", error);
          window.alert(error instanceof Error ? error.message : "Unable to download this file.");
        })}
      >
        <Download size={17} /> {buttonLabel}
      </Button>
    </div>
  );
}

function toYouTubeEmbedUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");

    if (host === "youtu.be") {
      const videoId = url.pathname.split("/").filter(Boolean)[0];
      return videoId ? `https://www.youtube-nocookie.com/embed/${videoId}` : value;
    }

    if (host === "youtube.com" || host === "m.youtube.com") {
      if (url.pathname === "/watch") {
        const videoId = url.searchParams.get("v");
        return videoId ? `https://www.youtube-nocookie.com/embed/${videoId}` : value;
      }

      const parts = url.pathname.split("/").filter(Boolean);
      if (["embed", "shorts", "live"].includes(parts[0]) && parts[1]) {
        return `https://www.youtube-nocookie.com/embed/${parts[1]}`;
      }
    }
  } catch {
    return value;
  }

  return value;
}
