import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PublicPageShell from "../components/layout/PublicPageShell";
import Button from "../components/ui/Button";
import useAuth from "../hooks/useAuth";
import {
  saveAudienceAttempt,
  saveAudienceScore,
  getPublicSeminarQuestions,
  registerSeminarAttendance,
  watchOwnSeminarAttendance,
  submitSeminarAnswers,
  watchAudienceAttempts,
  watchAudienceScores,
  watchCompetitionEvents,
  watchJudgeScores,
  watchParticipants,
  watchParticipantResponses,
  watchSeminarResources,
  watchSeminarQuestionAttempts,
  watchSeminarSessions,
  type AudienceAttempt,
  type AudienceScore,
  type CompetitionEvent,
  type JudgeScore,
  type Participant,
  type SeminarResource,
  type SeminarQuestion,
  type SeminarQuestionAttempt,
  type SeminarParticipantResponse,
  type SeminarSession,
} from "../firebase/seminarCompetition";
export default function SeminarLivePage() {
  const { seminarId = "" } = useParams();
  const seminarReturnPath = `/seminar/${encodeURIComponent(seminarId)}/live`;
  const seminarLoginPath = `/login?role=student&redirect=${encodeURIComponent(seminarReturnPath)}`;
  const seminarRegistrationPath = `/register?role=student&redirect=${encodeURIComponent(seminarReturnPath)}`;
  const { currentUser, userProfile } = useAuth();
  const [events, setEvents] = useState<CompetitionEvent[]>([]),
    [people, setPeople] = useState<Participant[]>([]),
    [judges, setJudges] = useState<JudgeScore[]>([]),
    [audience, setAudience] = useState<AudienceScore[]>([]),
    [attempts, setAttempts] = useState<AudienceAttempt[]>([]),
    [resources, setResources] = useState<SeminarResource[]>([]),
    [sessions, setSessions] = useState<SeminarSession[]>([]),
    [questionAttempts, setQuestionAttempts] = useState<
      SeminarQuestionAttempt[]
    >([]),
    [participantResponses, setParticipantResponses] = useState<SeminarParticipantResponse[]>([]),
    [questions, setQuestions] = useState<SeminarQuestion[]>([]),
    [answers, setAnswers] = useState<Record<string, string>>({}),
    [selectedEvent, setSelectedEvent] = useState(""),
    [selectedSession, setSelectedSession] = useState(""),
    [participationMessage, setParticipationMessage] = useState(""),
    [attendanceDetails, setAttendanceDetails] = useState({ phoneNumber: "", programme: "", className: "" }),
    [vote, setVote] = useState({ participantId: "", checklist: [] as Array<{ criterion: string; score: number; maximum: number }> }),
    [challenge, setChallenge] = useState({
      eventId: "",
      score: 0,
      maximum: 20,
    });
  useEffect(() => {
    const u = [
      watchCompetitionEvents(seminarId, setEvents),
      watchParticipants(seminarId, setPeople),
      watchJudgeScores(seminarId, setJudges),
      watchAudienceScores(seminarId, setAudience),
      watchAudienceAttempts(seminarId, setAttempts),
      watchSeminarResources(seminarId, setResources),
      watchSeminarSessions(seminarId, setSessions),
      watchSeminarQuestionAttempts(seminarId, setQuestionAttempts),
      watchParticipantResponses(seminarId, setParticipantResponses),
    ];
    return () => u.forEach((x) => x());
  }, [seminarId]);
  useEffect(() => {
    if (currentUser) return;
    sessionStorage.setItem("redirectAfterLogin", seminarReturnPath);
  }, [currentUser, seminarReturnPath]);
  useEffect(() => {
    const profile = (userProfile || {}) as Record<string, unknown>;
    setAttendanceDetails({ phoneNumber: String(profile.phoneNumber || profile.phone || ""), programme: String(profile.programmeTitle || profile.programme || ""), className: String(profile.className || profile.yearOfStudy || profile.academicYear || "") });
  }, [userProfile]);
  useEffect(() => {
    if (!currentUser || !selectedSession) return;
    return watchOwnSeminarAttendance(seminarId, selectedSession, currentUser.uid, (record) => {
      if (record?.status === "confirmed") setParticipationMessage("Attendance confirmed by the attendance officer. You may now use the Participants page.");
      else if (record?.status === "rejected") setParticipationMessage("Attendance was not confirmed. Please contact the attendance officer.");
      else if (record?.status === "pending") setParticipationMessage("Attendance captured and sent to the attendance officer for confirmation.");
    });
  }, [currentUser, selectedSession, seminarId]);
  useEffect(() => {
    const liveEvents = events.filter((item) => item.status === "live");
    if (!liveEvents.some((item) => item.id === selectedEvent)) {
      setSelectedEvent(liveEvents[0]?.id || "");
    }
  }, [events, selectedEvent]);
  useEffect(() => {
    if (!selectedEvent) {
      setQuestions([]);
      return;
    }
    let active = true;
    const refreshQuestions = () => {
      void getPublicSeminarQuestions(seminarId, selectedEvent)
        .then((items) => {
          if (active) setQuestions(items);
        })
        .catch(() => {
          if (active) setQuestions([]);
        });
    };
    refreshQuestions();
    const refreshTimer = window.setInterval(refreshQuestions, 5000);
    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, [seminarId, selectedEvent]);
  const board = useMemo(
    () =>
      people
        .map((p) => {
          const j = judges.filter((x) => x.participantId === p.id),
            a = audience.filter((x) => x.participantId === p.id);
          const requiredJudges = events.find((event) => event.id === p.eventId)?.requiredJudges || 2;
          const resultsReleased = events.find((event) => event.id === p.eventId)?.resultsReleased === true;
          return {
            p,
            j,
            official:
              resultsReleased && j.length >= requiredJudges
                ? j.slice(0, requiredJudges).reduce((s, x) => s + (x.total / x.maximum) * 100, 0) / requiredJudges
                : null,
            requiredJudges,
            resultsReleased,
            audience: a.length
              ? a.reduce((s, x) => s + (x.total / x.maximum) * 100, 0) /
                a.length
              : null,
            votes: a.length,
          };
        })
        .sort((a, b) => (b.official ?? -1) - (a.official ?? -1)),
    [people, judges, audience, events],
  );
  const name = String(
    (userProfile as Record<string, unknown> | null)?.fullName ||
      currentUser?.email ||
      "Audience member",
  );
  const voteParticipant = people.find((item) => item.id === vote.participantId);
  const voteEvent = events.find((item) => item.id === voteParticipant?.eventId);
  const voteTotal = vote.checklist.reduce((sum, item) => sum + item.score, 0);
  const voteMaximum = vote.checklist.reduce((sum, item) => sum + item.maximum, 0);
  return (
    <PublicPageShell>
      <section className="bg-gradient-to-br from-slate-950 to-blue-800 px-5 py-14 text-white">
        <div className="mx-auto max-w-6xl">
          <p className="font-bold uppercase tracking-widest text-blue-200">
            Live seminar results
          </p>
          <h1 className="mt-3 text-4xl font-black">Seminar Leaderboard</h1>
          <p className="mt-3 max-w-2xl text-blue-100">
            Each event specifies whether one or two judges are required. Audience scoring is published separately and never changes the official rank.
          </p>
          <Link className="mt-5 inline-flex rounded-xl bg-white px-5 py-3 font-bold text-blue-800" to={`/seminar/${seminarId}/participants`}>Open Participants page</Link>
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-8 px-5 py-8">
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border bg-white p-6 shadow-sm">
            <h2 className="text-xl font-black">
              Register and record attendance
            </h2>
            {!currentUser ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Link className="rounded-xl bg-blue-700 px-4 py-3 text-center font-bold text-white" to={seminarLoginPath}>
                  Sign in to join seminar
                </Link>
                <Link className="rounded-xl border border-blue-700 px-4 py-3 text-center font-bold text-blue-700" to={seminarRegistrationPath}>
                  Create student account
                </Link>
                <p className="text-sm text-slate-600 sm:col-span-2">
                  You will return directly to this seminar after signing in or registering.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <select
                  className="w-full rounded-xl border p-3"
                  value={selectedSession}
                  onChange={(event) => setSelectedSession(event.target.value)}
                >
                  <option value="">Select today&apos;s session</option>
                  {sessions
                    .filter((item) => item.status === "open")
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} · {item.date} {item.startTime}
                      </option>
                    ))}
                </select>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input required className="w-full rounded-xl border p-3" value={attendanceDetails.phoneNumber} onChange={(event) => setAttendanceDetails({ ...attendanceDetails, phoneNumber: event.target.value })} placeholder="Phone number" />
                  <input required className="w-full rounded-xl border p-3" value={attendanceDetails.programme} onChange={(event) => setAttendanceDetails({ ...attendanceDetails, programme: event.target.value })} placeholder="Programme" />
                  <input required className="w-full rounded-xl border p-3" value={attendanceDetails.className} onChange={(event) => setAttendanceDetails({ ...attendanceDetails, className: event.target.value })} placeholder="Class / year" />
                </div>
                <Button
                  disabled={!selectedSession || !attendanceDetails.phoneNumber.trim() || !attendanceDetails.programme.trim() || !attendanceDetails.className.trim()}
                  onClick={async () => {
                    const session = sessions.find(
                      (item) => item.id === selectedSession,
                    );
                    if (!session || !currentUser) return;
                    await registerSeminarAttendance(seminarId, {
                      sessionId: session.id,
                      sessionTitle: session.title,
                      userId: currentUser.uid,
                      attendeeName: name,
                      attendeeEmail: currentUser.email || "",
                      ...attendanceDetails,
                    });
                    setParticipationMessage(
                      "Attendance captured and sent to the attendance officer for confirmation.",
                    );
                  }}
                >
                  Register attendance
                </Button>
              </div>
            )}
            {participationMessage && (
              <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
                {participationMessage}
              </p>
            )}
          </div>
          <div className="rounded-2xl border bg-white p-6 shadow-sm">
            <h2 className="text-xl font-black">Audience question challenge</h2>
            <p className="mt-1 text-sm text-slate-600">
              The audience receives the same question set as participants, and only while the selected event is live.
            </p>
            <select
              className="mt-4 w-full rounded-xl border p-3"
              value={selectedEvent}
              onChange={(event) => setSelectedEvent(event.target.value)}
            >
              <option value="">Select event questions</option>
              {events.filter((item) => item.status === "live").map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
            {questions.length > 0 && (
              <form
                className="mt-4 space-y-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (!currentUser) {
                    setParticipationMessage(
                      "Sign in before submitting answers.",
                    );
                    return;
                  }
                  const attempt = await submitSeminarAnswers(
                    seminarId,
                    selectedEvent,
                    answers,
                  );
                  setParticipationMessage(
                    attempt.pendingSubjective
                      ? `MCQ score: ${attempt.score}/${attempt.maximum}. Written answers are awaiting committee review.`
                      : `Result submitted: ${attempt.score}/${attempt.maximum}.`,
                  );
                }}
              >
                {questions.map((question, index) => (
                  <div
                    key={question.id}
                    className="rounded-xl border bg-slate-50 p-4"
                  >
                    <p className="font-black">
                      {index + 1}. {question.prompt}{" "}
                      <span className="text-sm text-slate-500">
                        ({question.marks} marks)
                      </span>
                    </p>
                    {question.type === "mcq" ? (
                      <div className="mt-3 space-y-2">
                        {question.options.map((option) => (
                          <label key={option} className="flex gap-2">
                            <input
                              required
                              name={question.id}
                              type="radio"
                              value={option}
                              checked={answers[question.id] === option}
                              onChange={(event) =>
                                setAnswers({
                                  ...answers,
                                  [question.id]: event.target.value,
                                })
                              }
                            />
                            <span>{option}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <textarea
                        required
                        className="mt-3 min-h-28 w-full rounded-xl border bg-white p-3"
                        value={answers[question.id] || ""}
                        onChange={(event) =>
                          setAnswers({
                            ...answers,
                            [question.id]: event.target.value,
                          })
                        }
                        placeholder={
                          question.type === "short-answer"
                            ? "Enter your short answer"
                            : "Enter your detailed answer"
                        }
                      />
                    )}
                  </div>
                ))}
                <Button type="submit">Submit answers</Button>
              </form>
            )}
            {selectedEvent && questions.length === 0 && (
              <p className="mt-3 text-sm text-slate-500">
                Questions are not currently available for this live event.
              </p>
            )}
          </div>
        </section>
        <section>
          <h2 className="text-2xl font-black">Audience question leaderboard</h2>
          <p className="mt-1 text-sm text-slate-600">
            Objective scores appear immediately. Attempts containing short or
            long answers remain marked as awaiting review.
          </p>
          <div className="mt-4 overflow-x-auto rounded-2xl border bg-white">
            <table className="w-full min-w-[600px] text-left">
              <thead>
                <tr className="border-b bg-slate-50">
                  <th className="p-3">Rank</th>
                  <th className="p-3">Participant</th>
                  <th className="p-3">Department</th>
                  <th className="p-3">Event</th>
                  <th className="p-3">Score</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {[...questionAttempts]
                  .sort(
                    (a, b) =>
                      (b.maximum ? b.score / b.maximum : 0) -
                      (a.maximum ? a.score / a.maximum : 0),
                  )
                  .map((attempt, index) => (
                    <tr key={attempt.id} className="border-b">
                      <td className="p-3 font-black">{index + 1}</td>
                      <td className="p-3 font-semibold">
                        {attempt.participantName}
                      </td>
                      <td className="p-3">{attempt.department || "Not recorded"}</td>
                      <td className="p-3">
                        {events.find((item) => item.id === attempt.eventId)
                          ?.title || "Event"}
                      </td>
                      <td className="p-3 font-black">
                        {attempt.maximum > 0
                          ? `${attempt.score}/${attempt.maximum}`
                          : "Pending"}
                      </td>
                      <td className="p-3">
                        {attempt.pendingSubjective
                          ? "Written answers awaiting review"
                          : "Marked"}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <h2 className="text-2xl font-black">Participant answers</h2>
          <p className="mt-1 text-sm text-slate-600">Published responses are shown against the exact question for transparent audience review. Correct answers and marking guides remain restricted to the committee.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {participantResponses.map((item) => <article key={item.id} className="rounded-2xl border bg-white p-5"><p className="text-sm font-black uppercase text-blue-700">{item.participantName}</p><h3 className="mt-2 font-bold">{item.questionPrompt}</h3><p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3"><strong>Participant answer:</strong> {item.response}</p></article>)}
            {participantResponses.length === 0 && <p className="rounded-2xl border bg-white p-5 text-slate-500 md:col-span-2">No participant answers have been published yet.</p>}
          </div>
        </section>
        <section>
          <h2 className="text-2xl font-black">Official leaderboard</h2>
          <div className="mt-4 space-y-4">
            {board.map((x, i) => (
              <article
                key={x.p.id}
                className="rounded-2xl border bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-blue-700">
                      #{i + 1} ·{" "}
                      {events.find((e) => e.id === x.p.eventId)?.title ||
                        "Event"}
                    </p>
                    <h3 className="text-xl font-black">{x.p.name}</h3>
                    <p className="text-slate-500">{x.p.department}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-black">
                      {x.official == null
                        ? "Pending"
                        : `${x.official.toFixed(1)}%`}
                    </p>
                    <p className="text-sm text-slate-500">
                      {x.j.length}/{x.requiredJudges} judge score{x.requiredJudges === 1 ? "" : "s"} · Audience{" "}
                      {x.audience == null ? "—" : `${x.audience.toFixed(1)}%`} (
                      {x.votes})
                    </p>
                  </div>
                </div>
                {x.resultsReleased && x.j.length > 0 && (
                  <details className="mt-4 rounded-xl bg-slate-50 p-4">
                    <summary className="cursor-pointer font-bold">
                      View published judge checklists
                    </summary>
                    {x.j.map((j) => (
                      <div className="mt-4 border-t pt-3" key={j.id}>
                        <b>
                          {j.judgeName}: {j.total}/{j.maximum}
                        </b>
                        {j.checklist.map((c) => (
                          <p className="mt-1 text-sm" key={c.criterion}>
                            {c.criterion}: {c.score}/{c.maximum}
                            {c.comment ? ` — ${c.comment}` : ""}
                          </p>
                        ))}
                      </div>
                    ))}
                  </details>
                )}
              </article>
            ))}
          </div>
        </section>
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border bg-white p-6">
            <h2 className="text-xl font-black">Audience scoring</h2>
            <p className="mt-1 text-sm text-slate-600">Audience scores use the same event checklist as the judges but remain separate from official marks.</p>
            {!currentUser ? (
              <div className="mt-3"><p>
                Please{" "}
                <Link className="font-bold text-blue-700" to={seminarLoginPath}>
                  sign in
                </Link>{" "}
                to score. One score per participant is retained.
              </p><div className="mt-4 space-y-3">{events.filter((item) => item.status === "live").map((item) => <details key={item.id} className="rounded-xl bg-slate-50 p-3"><summary className="cursor-pointer font-bold">View {item.title} checklist</summary><div className="mt-2 space-y-1">{(item.rubric || []).map((criterion) => <p key={criterion.criterion} className="text-sm">{criterion.criterion} — {criterion.maximum} marks</p>)}</div></details>)}</div></div>
            ) : (
              <div className="mt-4 space-y-3">
                <select
                  className="w-full rounded-xl border p-3"
                  value={vote.participantId}
                  onChange={(e) => { const participant = people.find((item) => item.id === e.target.value); const event = events.find((item) => item.id === participant?.eventId); setVote({ participantId: e.target.value, checklist: (event?.rubric || []).map((criterion) => ({ ...criterion, score: 0 })) }); }}
                >
                  <option value="">Select participant</option>
                  {people.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {vote.checklist.map((criterion, index) => <label key={criterion.criterion} className="block rounded-xl bg-slate-50 p-3"><span className="flex justify-between text-sm font-bold"><span>{criterion.criterion}</span><span>/{criterion.maximum}</span></span><input className="mt-2 w-full rounded-lg border bg-white p-2" type="number" min="0" max={criterion.maximum} value={criterion.score} onChange={(event) => setVote({ ...vote, checklist: vote.checklist.map((item, itemIndex) => itemIndex === index ? { ...item, score: Math.max(0, Math.min(item.maximum, Number(event.target.value))) } : item) })}/></label>)}
                {vote.participantId && vote.checklist.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">This event has no structured checklist yet. Ask the organiser to save one before audience scoring.</p>}
                {vote.checklist.length > 0 && <p className="text-lg font-black">Audience total: {voteTotal}/{voteMaximum}</p>}
                <Button
                  disabled={!voteParticipant || voteMaximum <= 0}
                  onClick={async () => {
                    const p = people.find((x) => x.id === vote.participantId);
                    if (p && currentUser)
                      await saveAudienceScore(seminarId, {
                        participantId: p.id,
                        eventId: p.eventId,
                        userId: currentUser.uid,
                        voterName: name,
                        total: voteTotal,
                        maximum: voteMaximum,
                        checklist: vote.checklist,
                      });
                  }}
                >
                  Submit audience score
                </Button>
                {voteEvent && <p className="text-xs text-slate-500">Scoring rubric: {voteEvent.title}</p>}
              </div>
            )}
          </div>
          <div className="rounded-2xl border bg-white p-6">
            <h2 className="text-xl font-black">Audience challenge</h2>
            {!currentUser ? (
              <p className="mt-3">
                Sign in to submit your independent event result.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                <select
                  className="w-full rounded-xl border p-3"
                  value={challenge.eventId}
                  onChange={(e) =>
                    setChallenge({ ...challenge, eventId: e.target.value })
                  }
                >
                  <option value="">Select event</option>
                  {events.map((e) => (
                    <option value={e.id} key={e.id}>
                      {e.title}
                    </option>
                  ))}
                </select>
                <input
                  className="w-full rounded-xl border p-3"
                  type="number"
                  min="0"
                  max={challenge.maximum}
                  value={challenge.score}
                  onChange={(e) =>
                    setChallenge({
                      ...challenge,
                      score: Number(e.target.value),
                    })
                  }
                />
                <Button
                  onClick={async () => {
                    if (currentUser)
                      await saveAudienceAttempt(seminarId, {
                        eventId: challenge.eventId,
                        userId: currentUser.uid,
                        participantName: name,
                        score: challenge.score,
                        maximum: challenge.maximum,
                      });
                  }}
                >
                  Publish my result
                </Button>
              </div>
            )}
            <ol className="mt-5 space-y-2">
              {[...attempts]
                .sort((a, b) => b.score / b.maximum - a.score / a.maximum)
                .map((a, i) => (
                  <li className="flex justify-between border-b py-2" key={a.id}>
                    <span>
                      {i + 1}. {a.participantName}
                    </span>
                    <b>
                      {a.score}/{a.maximum}
                    </b>
                  </li>
                ))}
            </ol>
          </div>
        </section>
        <section>
          <h2 className="text-xl font-black">
            Public questions and scoring resources
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {resources.map((r) => (
              <a
                className="rounded-xl border bg-white p-4 font-bold text-blue-700"
                href={r.fileUrl}
                target="_blank"
                rel="noreferrer"
                key={r.id}
              >
                {r.title}
                <small className="mt-1 block font-normal uppercase text-slate-500">
                  {r.kind}
                </small>
              </a>
            ))}
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
