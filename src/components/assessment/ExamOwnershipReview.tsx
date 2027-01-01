import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../../config/firebase";
import Button from "../ui/Button";

type Decision = "confirm" | "dispute";
type Review = {
  title: string;
  revision: string;
  institution: string;
  course: string;
  canConfirm: boolean;
  decision: Decision | null;
};

export default function ExamOwnershipReview({ id, original }: { id: string; original: boolean }) {
  const [view, setView] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!original) return <p className="mt-4 text-sm text-amber-800">
    Ownership requires administrator review. Only the recorded owner can confirm this paper.
  </p>;

  async function review(action: Decision | "preview") {
    setBusy(true);
    setError("");
    try {
      const call = httpsCallable<object, Review>(functions, "reviewExaminationOwnership");
      const result = await call({ examinationId: id, action, ...(view ? { revision: view.revision } : {}) });
      setView(result.data);
    } catch (err) {
      setView(null);
      const code = (err as {code?: string})?.code;
      setError(code === "functions/aborted" || code === "functions/already-exists"
        ? "The record changed. Reopen the review to see the latest details."
        : code === "functions/permission-denied" || code === "functions/failed-precondition"
          ? "This paper cannot be confirmed from your account. Contact an administrator."
          : "Could not verify the review status. Reopen the review before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return <section aria-label="Examination ownership" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-slate-800">
    <h3 className="font-semibold">Examination ownership</h3>
    {error && <p role="alert" className="mt-2 text-red-800">{error}</p>}
    {!view ? <>
      <p className="my-2">The institution for this paper is unconfirmed.</p>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => review("preview")}>
        {busy ? "Checking…" : "Review ownership"}
      </Button>
    </> : <>
      <p className="mt-2 font-medium">{view.title}</p>
      <p>{view.course || "Course not recorded"}</p>
      {view.institution && <p className="font-semibold">{view.institution}</p>}
      {view.decision ? <p role="status" className="mt-2">
        {view.decision === "confirm" ? "Confirmation recorded." : "Dispute recorded."} Awaiting administrator review.
      </p> : <>
        <p className="my-2">{view.canConfirm
          ? "Did you create this paper for the institution shown above?"
          : "The records do not establish a matching course and institution. Send this paper for manual review."}</p>
        <div className="flex flex-wrap gap-2">
          {view.canConfirm && <Button size="sm" disabled={busy} onClick={() => review("confirm")}>Yes, confirm ownership</Button>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => review("dispute")}>
            {view.canConfirm ? "Report incorrect details" : "Request manual review"}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setView(null)}>Cancel</Button>
        </div>
      </>}
      <p className="mt-2 text-xs text-slate-600">This review leaves student access, submissions and marks unchanged.</p>
    </>}
  </section>;
}
