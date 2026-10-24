import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import StudentLayout from "../components/layout/StudentLayout";
import Button from "../components/ui/Button";
import useAuth from "../hooks/useAuth";
import { getPublicSeminarQuestions, submitParticipantAnswers, watchCompetitionEvents, type CompetitionEvent, type SeminarQuestion } from "../firebase/seminarCompetition";

export default function SeminarParticipantsPage() {
  const { seminarId = "" } = useParams();
  const { userProfile } = useAuth();
  const [events, setEvents] = useState<CompetitionEvent[]>([]);
  const [eventId, setEventId] = useState("");
  const [questions, setQuestions] = useState<SeminarQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const profile = (userProfile || {}) as Record<string, unknown>;

  useEffect(() => watchCompetitionEvents(seminarId, setEvents), [seminarId]);
  useEffect(() => {
    const live = events.filter((event) => event.status === "live");
    if (!live.some((event) => event.id === eventId)) setEventId(live[0]?.id || "");
  }, [events, eventId]);
  useEffect(() => {
    if (!eventId) { setQuestions([]); return; }
    void getPublicSeminarQuestions(seminarId, eventId).then(setQuestions).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Questions could not be loaded."));
  }, [seminarId, eventId]);

  return <StudentLayout>
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-blue-900 to-cyan-700 p-6 text-white">
        <p className="text-sm font-black uppercase tracking-widest text-cyan-100">Participant workspace</p>
        <h1 className="mt-2 text-3xl font-black">Live seminar questions</h1>
        <p className="mt-2 text-blue-100">Your typed responses are captured automatically and published for transparent audience viewing when you submit. Your sign-in email must be among the five members manually selected by your departmental coordinator.</p>
        <p className="mt-3 text-sm font-semibold">{String(profile.fullName || "Participant")} · {String(profile.department || profile.departmentName || profile.programmeTitle || "Department not recorded")}</p>
      </div>
      <div className="rounded-2xl border bg-white p-5">
        <label className="text-sm font-bold" htmlFor="participant-event">Live event</label>
        <select id="participant-event" className="mt-2 w-full rounded-xl border p-3" value={eventId} onChange={(event) => { setEventId(event.target.value); setAnswers({}); setMessage(""); }}>
          <option value="">No live event selected</option>
          {events.filter((event) => event.status === "live").map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
        </select>
        <p className="mt-2 text-sm text-slate-600">Attendance must be confirmed before participant answers can be submitted.</p>
      </div>
      {message && <p className="rounded-xl bg-blue-50 p-4 font-semibold text-blue-900">{message}</p>}
      {questions.length > 0 && <form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        try { setBusy(true); const result = await submitParticipantAnswers(seminarId, eventId, answers); setMessage(`${result.responseCount} response${result.responseCount === 1 ? "" : "s"} submitted and captured automatically.`); }
        catch (error) { setMessage(error instanceof Error ? error.message : "Answers could not be submitted."); }
        finally { setBusy(false); }
      }}>
        {questions.map((question, index) => <article key={question.id} className="rounded-2xl border bg-white p-5">
          <h2 className="font-black">{index + 1}. {question.prompt} <span className="text-sm text-slate-500">({question.marks} marks)</span></h2>
          {question.type === "mcq" ? <div className="mt-3 space-y-2">{question.options.map((option) => <label key={option} className="flex gap-2 rounded-lg bg-slate-50 p-3"><input required type="radio" name={question.id} value={option} checked={answers[question.id] === option} onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })}/><span>{option}</span></label>)}</div> : <textarea required className="mt-3 min-h-32 w-full rounded-xl border p-3" value={answers[question.id] || ""} onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })} placeholder="Type your response here" />}
        </article>)}
        <Button type="submit" loading={busy}>Submit participant answers</Button>
      </form>}
      {eventId && questions.length === 0 && <p className="rounded-2xl border bg-white p-5 text-slate-600">No participant questions are currently available.</p>}
      <Link className="inline-flex font-bold text-blue-700" to={`/seminar/${seminarId}/live`}>Return to seminar audience page</Link>
    </div>
  </StudentLayout>;
}
