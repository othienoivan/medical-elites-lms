import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PublicPageShell from "../components/layout/PublicPageShell";
import Button from "../components/ui/Button";
import useAuth from "../hooks/useAuth";
import {
  getPublicSeminarQuestions,
  registerSeminarAttendance,
  submitSeminarAnswers,
  watchCompetitionEvents,
  watchJudgeScores,
  watchOwnSeminarAttendance,
  watchParticipantResponses,
  watchParticipants,
  watchSeminarQuestionAttempts,
  watchSeminarSessions,
  type CompetitionEvent,
  type JudgeScore,
  type Participant,
  type SeminarQuestion,
  type SeminarQuestionAttempt,
  type SeminarParticipantResponse,
  type SeminarSession,
} from "../firebase/seminarCompetition";

export default function SeminarLivePage() {
  const { seminarId = "" } = useParams();
  const { currentUser, userProfile } = useAuth();
  const returnPath = `/seminar/${encodeURIComponent(seminarId)}/live`;
  const [events, setEvents] = useState<CompetitionEvent[]>([]),
    [teams, setTeams] = useState<Participant[]>([]),
    [scores, setScores] = useState<JudgeScore[]>([]),
    [sessions, setSessions] = useState<SeminarSession[]>([]),
    [responses, setResponses] = useState<SeminarParticipantResponse[]>([]);
  const [questions, setQuestions] = useState<SeminarQuestion[]>([]),
    [questionAttempts, setQuestionAttempts] = useState<
      SeminarQuestionAttempt[]
    >([]),
    [selectedEvent, setSelectedEvent] = useState(""),
    [answers, setAnswers] = useState<Record<string, string>>({});
  const [selectedSession, setSelectedSession] = useState(""),
    [message, setMessage] = useState(""),
    [details, setDetails] = useState({
      phoneNumber: "",
      programme: "",
      className: "",
    });
  const profile = (userProfile || {}) as Record<string, unknown>;
  const attendeeName = String(
    profile.fullName || currentUser?.email || "Seminar participant",
  );
  useEffect(() => {
    const stops = [
      watchCompetitionEvents(seminarId, setEvents),
      watchParticipants(seminarId, setTeams),
      watchJudgeScores(seminarId, setScores),
      watchSeminarSessions(seminarId, setSessions),
      watchParticipantResponses(seminarId, setResponses),
      watchSeminarQuestionAttempts(seminarId, setQuestionAttempts),
    ];
    return () => stops.forEach((stop) => stop());
  }, [seminarId]);
  useEffect(() => {
    setDetails({
      phoneNumber: String(profile.phoneNumber || profile.phone || ""),
      programme: String(profile.programmeTitle || profile.programme || ""),
      className: String(
        profile.className || profile.yearOfStudy || profile.academicYear || "",
      ),
    });
  }, [userProfile]);
  useEffect(() => {
    if (!currentUser || !selectedSession) return;
    return watchOwnSeminarAttendance(
      seminarId,
      selectedSession,
      currentUser.uid,
      (record) => {
        if (record?.status === "confirmed")
          setMessage(
            "Attendance confirmed by the attendance officer. You may now use the Participants page.",
          );
        else if (record?.status === "rejected")
          setMessage(
            "Attendance was not confirmed. Please contact the attendance officer.",
          );
        else if (record?.status === "pending")
          setMessage(
            "Attendance captured and sent to the attendance officer for confirmation.",
          );
      },
    );
  }, [currentUser, selectedSession, seminarId]);
  useEffect(() => {
    const liveEvents = events.filter((event) => event.status === "live");
    if (!liveEvents.some((event) => event.id === selectedEvent))
      setSelectedEvent(liveEvents[0]?.id || "");
  }, [events, selectedEvent]);
  useEffect(() => {
    if (!selectedEvent) {
      setQuestions([]);
      return;
    }
    let active = true;
    const refresh = () =>
      void getPublicSeminarQuestions(seminarId, selectedEvent)
        .then((rows) => {
          if (active) setQuestions(rows);
        })
        .catch(() => {
          if (active) setQuestions([]);
        });
    refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [seminarId, selectedEvent]);
  const board = useMemo(
    () =>
      teams
        .map((team) => {
          const event = events.find((item) => item.id === team.eventId);
          const judgeRows = scores.filter(
            (score) => score.participantId === team.id,
          );
          const required = event?.requiredJudges || 2;
          const judgeAverage =
            judgeRows.length >= required
              ? judgeRows
                  .slice(0, required)
                  .reduce(
                    (sum, score) =>
                      sum +
                      (score.maximum > 0
                        ? (score.total / score.maximum) * 65
                        : 0),
                    0,
                  ) / required
              : null;
          const safetyFlag = judgeRows.some(
            (score) => score.criticalSafetyViolation,
          );
          const official =
            event?.resultsReleased && judgeAverage !== null
              ? (team.theoryWeightedScore || 0) + judgeAverage
              : null;
          return {
            team,
            event,
            judgeRows,
            required,
            judgeAverage,
            safetyFlag,
            official,
          };
        })
        .sort((a, b) => (b.official ?? -1) - (a.official ?? -1)),
    [events, scores, teams],
  );
  return (
    <PublicPageShell>
      <section className="bg-gradient-to-br from-slate-950 to-blue-800 px-5 py-14 text-white">
        <div className="mx-auto max-w-6xl">
          <p className="font-bold uppercase tracking-widest text-blue-200">
            Verified seminar results
          </p>
          <h1 className="mt-3 text-4xl font-black">Seminar Competition</h1>
          <p className="mt-3 max-w-3xl text-blue-100">
            Official totals combine automatically marked theory questions out of
            35 with the required judges’ averaged teach-back and practical score
            out of 65.
          </p>
          <Link
            className="mt-5 inline-flex rounded-xl bg-white px-5 py-3 font-bold text-blue-800"
            to={`/seminar/${seminarId}/participants`}
          >
            Open Participants page
          </Link>
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-8 px-5 py-8">
        <section className="rounded-2xl border bg-white p-6 shadow-sm">
          <h2 className="text-xl font-black">Register and record attendance</h2>
          {!currentUser ? (
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                className="rounded-xl bg-blue-700 px-4 py-3 font-bold text-white"
                to={`/login?role=student&redirect=${encodeURIComponent(returnPath)}`}
              >
                Sign in to join seminar
              </Link>
              <Link
                className="rounded-xl border border-blue-700 px-4 py-3 font-bold text-blue-700"
                to={`/register?role=student&redirect=${encodeURIComponent(returnPath)}`}
              >
                Create student account
              </Link>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <select
                className="w-full rounded-xl border p-3"
                value={selectedSession}
                onChange={(event) => setSelectedSession(event.target.value)}
              >
                <option value="">Select today’s session</option>
                {sessions
                  .filter((item) => item.status === "open")
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} · {item.date} {item.startTime}
                    </option>
                  ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  className="rounded-xl border p-3"
                  value={details.phoneNumber}
                  onChange={(event) =>
                    setDetails({ ...details, phoneNumber: event.target.value })
                  }
                  placeholder="Phone number"
                />
                <input
                  className="rounded-xl border p-3"
                  value={details.programme}
                  onChange={(event) =>
                    setDetails({ ...details, programme: event.target.value })
                  }
                  placeholder="Programme"
                />
                <input
                  className="rounded-xl border p-3"
                  value={details.className}
                  onChange={(event) =>
                    setDetails({ ...details, className: event.target.value })
                  }
                  placeholder="Class / year"
                />
              </div>
              <Button
                disabled={
                  !selectedSession ||
                  !details.phoneNumber ||
                  !details.programme ||
                  !details.className
                }
                onClick={async () => {
                  const session = sessions.find(
                    (item) => item.id === selectedSession,
                  );
                  if (!session || !currentUser) return;
                  await registerSeminarAttendance(seminarId, {
                    sessionId: session.id,
                    sessionTitle: session.title,
                    userId: currentUser.uid,
                    attendeeName,
                    attendeeEmail: currentUser.email || "",
                    ...details,
                  });
                  setMessage(
                    "Attendance captured and sent to the attendance officer for confirmation.",
                  );
                }}
              >
                Register attendance
              </Button>
            </div>
          )}
          {message && (
            <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
              {message}
            </p>
          )}
        </section>
        <section className="rounded-2xl border bg-white p-6 shadow-sm">
          <h2 className="text-xl font-black">Public question challenge</h2>
          <p className="mt-1 text-sm text-slate-600">
            Audience members can attempt the live question set for participation
            and engagement. These scores never affect the official team
            competition.
          </p>
          <select
            className="mt-4 w-full rounded-xl border p-3"
            value={selectedEvent}
            onChange={(event) => {
              setSelectedEvent(event.target.value);
              setAnswers({});
            }}
          >
            <option value="">Select live event</option>
            {events
              .filter((event) => event.status === "live")
              .map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
          </select>
          {!currentUser && (
            <p className="mt-3 text-sm">
              Please{" "}
              <Link
                className="font-bold text-blue-700"
                to={`/login?role=student&redirect=${encodeURIComponent(returnPath)}`}
              >
                sign in
              </Link>{" "}
              to attempt the public challenge.
            </p>
          )}
          {currentUser && questions.length > 0 && (
            <form
              className="mt-4 space-y-4"
              onSubmit={async (event) => {
                event.preventDefault();
                const attempt = await submitSeminarAnswers(
                  seminarId,
                  selectedEvent,
                  answers,
                );
                setMessage(
                  attempt.pendingSubjective
                    ? `MCQ score: ${attempt.score}/${attempt.maximum}. Written responses are awaiting review.`
                    : `Challenge submitted: ${attempt.score}/${attempt.maximum}.`,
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
                      placeholder="Enter your answer"
                    />
                  )}
                </div>
              ))}
              <Button type="submit">Submit public challenge</Button>
            </form>
          )}
        </section>
        <section>
          <h2 className="text-2xl font-black">Public question leaderboard</h2>
          <p className="mt-1 text-sm text-slate-600">
            This engagement leaderboard is separate from the official team
            results.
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
                      <td className="p-3">
                        {attempt.department || "Not recorded"}
                      </td>
                      <td className="p-3">
                        {events.find((event) => event.id === attempt.eventId)
                          ?.title || "Event"}
                      </td>
                      <td className="p-3 font-black">
                        {attempt.maximum > 0
                          ? `${attempt.score}/${attempt.maximum}`
                          : "Pending"}
                      </td>
                      <td className="p-3">
                        {attempt.pendingSubjective
                          ? "Written responses awaiting review"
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
          <p className="mt-1 text-sm text-slate-600">
            Submitted team responses remain available for transparency. Correct
            answers and marking guides are restricted to authorised academic
            staff.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {responses.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border bg-white p-5"
              >
                <p className="text-sm font-black uppercase text-blue-700">
                  {item.participantName} · {item.department}
                </p>
                <h3 className="mt-2 font-bold">{item.questionPrompt}</h3>
                <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3">
                  <strong>Team answer:</strong> {item.response}
                </p>
              </article>
            ))}
            {responses.length === 0 && (
              <p className="rounded-2xl border bg-white p-5 text-slate-500 md:col-span-2">
                No team answers have been submitted yet.
              </p>
            )}
          </div>
        </section>
        <section>
          <h2 className="text-2xl font-black">Official leaderboard</h2>
          <div className="mt-4 space-y-4">
            {board.map((row, index) => (
              <article
                key={row.team.id}
                className="rounded-2xl border bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-blue-700">
                      #{index + 1} · {row.event?.title || "Event"}
                    </p>
                    <h3 className="text-xl font-black">{row.team.name}</h3>
                    <p className="text-slate-500">{row.team.department}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-black">
                      {row.official === null
                        ? "Pending"
                        : `${row.official.toFixed(1)}/100`}
                    </p>
                    <p className="text-sm text-slate-500">
                      Theory {(row.team.theoryWeightedScore || 0).toFixed(1)}/35
                      · Judges{" "}
                      {row.judgeAverage === null
                        ? "pending"
                        : `${row.judgeAverage.toFixed(1)}/65`}
                    </p>
                    {row.safetyFlag && (
                      <p className="mt-1 font-bold text-red-700">
                        Critical safety review recorded
                      </p>
                    )}
                  </div>
                </div>
                {row.event?.resultsReleased && row.judgeRows.length > 0 && (
                  <details className="mt-4 rounded-xl bg-slate-50 p-4">
                    <summary className="cursor-pointer font-bold">
                      View released judge checklists
                    </summary>
                    {row.judgeRows.map((judge) => (
                      <div key={judge.id} className="mt-3 border-t pt-3">
                        <b>
                          {judge.judgeName}: {judge.total}/{judge.maximum}
                        </b>
                        {judge.criticalSafetyViolation && (
                          <p className="font-bold text-red-700">
                            Critical safety violation flagged
                          </p>
                        )}
                        {judge.checklist.map((criterion) => (
                          <p className="text-sm" key={criterion.criterion}>
                            {criterion.criterion}: {criterion.score}/
                            {criterion.maximum}
                            {criterion.comment ? ` — ${criterion.comment}` : ""}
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
      </div>
    </PublicPageShell>
  );
}
