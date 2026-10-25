import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Button from "../components/ui/Button";
import useAuth from "../hooks/useAuth";
import {
  getPublicSeminarQuestions,
  submitParticipantAnswers,
  validateParticipantAccess,
  watchCompetitionEvents,
  watchParticipants,
  type CompetitionEvent,
  type Participant,
  type SeminarQuestion,
} from "../firebase/seminarCompetition";

export default function SeminarParticipantsPage() {
  const { seminarId = "" } = useParams();
  const { userProfile } = useAuth();
  const [events, setEvents] = useState<CompetitionEvent[]>([]),
    [teams, setTeams] = useState<Participant[]>([]);
  const [eventId, setEventId] = useState(""),
    [teamId, setTeamId] = useState(""),
    [accessCode, setAccessCode] = useState("");
  const [questions, setQuestions] = useState<SeminarQuestion[]>([]),
    [answers, setAnswers] = useState<Record<string, string>>({});
  const [activeIndex, setActiveIndex] = useState(0),
    [secondsLeft, setSecondsLeft] = useState(0),
    [eventSecondsLeft, setEventSecondsLeft] = useState(0),
    [started, setStarted] = useState(false),
    [accessVerified, setAccessVerified] = useState(false);
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [mcqFeedback, setMcqFeedback] = useState<
    Array<{
      questionId: string;
      prompt: string;
      response: string;
      correct: boolean;
      correctOption: string;
      marksAwarded: number;
      maximum: number;
    }>
  >([]);
  const profile = (userProfile || {}) as Record<string, unknown>;
  const sortedQuestions = useMemo(
    () => [...questions].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [questions],
  );
  const current = sortedQuestions[activeIndex];
  const submissionLock = useRef(false);

  useEffect(() => {
    const stopEvents = watchCompetitionEvents(seminarId, setEvents);
    const stopTeams = watchParticipants(seminarId, setTeams);
    return () => {
      stopEvents();
      stopTeams();
    };
  }, [seminarId]);
  useEffect(() => {
    const live = events.filter((event) => event.status === "live");
    if (!live.some((event) => event.id === eventId))
      setEventId(live[0]?.id || "");
  }, [events, eventId]);
  useEffect(() => {
    if (current && started) setSecondsLeft(current.durationSeconds || 60);
  }, [activeIndex, current?.id, started]);

  const submit = useCallback(
    async (reason?: string) => {
      if (submissionLock.current || !started) return;
      submissionLock.current = true;
      try {
        setBusy(true);
        const result = await Promise.race([
          submitParticipantAnswers(
            seminarId,
            eventId,
            teamId,
            accessCode,
            answers,
          ),
          new Promise<never>((_, reject) =>
            window.setTimeout(
              () =>
                reject(
                  new Error(
                    "Submission timed out. Check the connection, then try again; your answers remain on this screen.",
                  ),
                ),
              35000,
            ),
          ),
        ]);
        setMessage(
          `${reason ? `${reason} ` : ""}${result.responseCount} team response${result.responseCount === 1 ? "" : "s"} captured. Theory score: ${result.theoryScore.toFixed(1)}/35.`,
        );
        setMcqFeedback(result.mcqFeedback);
        setStarted(false);
        if (document.fullscreenElement) await document.exitFullscreen();
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Answers could not be submitted.",
        );
      } finally {
        setBusy(false);
        submissionLock.current = false;
      }
    },
    [accessCode, answers, busy, eventId, seminarId, started, teamId],
  );

  useEffect(() => {
    if (!started || !current) return;
    const timer = window.setInterval(
      () =>
        setSecondsLeft((value) => {
          if (value > 1) return value - 1;
          if (activeIndex < sortedQuestions.length - 1)
            setActiveIndex((index) => index + 1);
          else void submit("Time expired.");
          return 0;
        }),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [activeIndex, current, sortedQuestions.length, started, submit]);
  useEffect(() => {
    if (!started) return;
    const timer = window.setInterval(
      () =>
        setEventSecondsLeft((value) => {
          if (value > 1) return value - 1;
          void submit("The whole event time expired.");
          return 0;
        }),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [started, submit]);
  useEffect(() => {
    if (!started) return;
    const enforce = () => {
      if (document.hidden || !document.fullscreenElement)
        void submit(
          "The session ended because the page was hidden or full-screen mode was exited.",
        );
    };
    document.addEventListener("visibilitychange", enforce);
    document.addEventListener("fullscreenchange", enforce);
    return () => {
      document.removeEventListener("visibilitychange", enforce);
      document.removeEventListener("fullscreenchange", enforce);
    };
  }, [started, submit]);

  async function verifyAccess() {
    if (!teamId || accessCode.trim().length < 6) {
      setMessage("Select your team and enter its private access code.");
      return;
    }
    try {
      setBusy(true);
      setMessage("");
      const eligibility = await validateParticipantAccess(
        seminarId,
        eventId,
        teamId,
        accessCode,
      );
      const availableQuestions = await getPublicSeminarQuestions(
        seminarId,
        eventId,
      );
      if (!availableQuestions.length)
        throw new Error("No participant questions are currently available.");
      setQuestions(availableQuestions);
      setAccessVerified(true);
      setMessage(
        `Access confirmed for ${eligibility.teamName}. You may now begin the timed event.`,
      );
    } catch (error) {
      setQuestions([]);
      setAccessVerified(false);
      setMessage(
        error instanceof Error
          ? error.message
          : "Your registration and team access could not be verified.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    if (!accessVerified || !sortedQuestions.length) {
      setMessage("Confirm registration and team access before starting.");
      return;
    }
    try {
      await document.documentElement.requestFullscreen();
      setAnswers({});
      setActiveIndex(0);
      const selectedEvent = events.find((event) => event.id === eventId);
      setEventSecondsLeft(
        selectedEvent?.durationSeconds ||
          sortedQuestions.reduce(
            (sum, question) => sum + (question.durationSeconds || 60),
            0,
          ),
      );
      setStarted(true);
      setMessage("");
    } catch {
      setMessage(
        "Full-screen permission is required before the timed questions can begin.",
      );
    }
  }

  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
        <div className="rounded-2xl bg-gradient-to-r from-blue-900 to-cyan-700 p-6 text-white">
          <p className="text-sm font-black uppercase tracking-widest text-cyan-100">
            Participant workspace
          </p>
          <h1 className="mt-2 text-3xl font-black">Timed team questions</h1>
          <p className="mt-2 text-blue-100">
            The five members agree on one response at the shared computer. Each
            question advances automatically when its time expires.
          </p>
          <p className="mt-3 text-sm font-semibold">
            {String(profile.fullName || "Participant")} ·{" "}
            {String(
              profile.department ||
                profile.departmentName ||
                profile.programmeTitle ||
                "Department not recorded",
            )}
          </p>
        </div>
        {!started && (
          <div className="space-y-3 rounded-2xl border bg-white p-5">
            <label className="text-sm font-bold" htmlFor="participant-event">
              Live event
            </label>
            <select
              id="participant-event"
              className="w-full rounded-xl border p-3"
              value={eventId}
              onChange={(event) => {
                setEventId(event.target.value);
                setTeamId("");
                setAccessCode("");
                setAccessVerified(false);
                setQuestions([]);
                setAnswers({});
              }}
              disabled={accessVerified}
            >
              <option value="">No live event selected</option>
              {events
                .filter((event) => event.status === "live")
                .map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.title} ·{" "}
                    {event.competitionType === "interdepartmental"
                      ? "Shared venue"
                      : event.department}
                  </option>
                ))}
            </select>
            <select
              className="w-full rounded-xl border p-3"
              value={teamId}
              onChange={(event) => {
                setTeamId(event.target.value);
                setAccessVerified(false);
                setQuestions([]);
              }}
              disabled={accessVerified}
            >
              <option value="">Select your five-member team</option>
              {teams
                .filter((team) => team.eventId === eventId)
                .map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name} · {team.department}
                  </option>
                ))}
            </select>
            <input
              className="w-full rounded-xl border p-3"
              type="password"
              value={accessCode}
              onChange={(event) => {
                setAccessCode(event.target.value);
                setAccessVerified(false);
                setQuestions([]);
              }}
              placeholder="Private team access code"
              disabled={accessVerified}
            />
            <p className="text-sm text-slate-600">
              Your contact and attendance details must be registered; officer confirmation is not required. Starting requires full-screen mode;
              changing tabs, hiding the page or exiting full screen ends and
              submits the attempt.
            </p>
            {!accessVerified ? (
              <Button loading={busy} onClick={() => void verifyAccess()}>
                Confirm registration and team access
              </Button>
            ) : (
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => void start()}>Begin timed event</Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setAccessVerified(false);
                    setQuestions([]);
                    setMessage("");
                  }}
                >
                  Change team
                </Button>
              </div>
            )}
          </div>
        )}
        {message && (
          <p className="rounded-xl bg-blue-50 p-4 font-semibold text-blue-900">
            {message}
          </p>
        )}
        {!started && mcqFeedback.length > 0 && (
          <section className="rounded-2xl border bg-white p-5 shadow-sm">
            <h2 className="text-xl font-black">Immediate MCQ feedback</h2>
            <div className="mt-4 space-y-3">
              {mcqFeedback.map((item) => (
                <div
                  key={item.questionId}
                  className={`rounded-xl border p-4 ${item.correct ? "border-emerald-300 bg-emerald-50" : "border-red-300 bg-red-50"}`}
                >
                  <p className="font-bold">{item.prompt}</p>
                  <p className="mt-1 text-sm">
                    Team answer: {item.response || "No answer"} · {item.correct ? "Correct" : `Incorrect — correct answer: ${item.correctOption}`}
                  </p>
                  <p className="mt-1 text-sm font-bold">
                    {item.marksAwarded}/{item.maximum} marks
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
        {started && current && (
          <section className="min-h-[70vh] rounded-2xl border bg-white p-6 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-black text-blue-800">
                Question {activeIndex + 1} of {sortedQuestions.length}
              </span>
              <span
                className={`rounded-full px-4 py-2 text-lg font-black ${secondsLeft <= 10 ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-800"}`}
              >
                {secondsLeft}s
              </span>
              <span
                className={`rounded-full px-4 py-2 text-lg font-black ${eventSecondsLeft <= 60 ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-800"}`}
              >
                Event {Math.floor(eventSecondsLeft / 60)}:
                {String(eventSecondsLeft % 60).padStart(2, "0")}
              </span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-blue-700"
                style={{
                  width: `${Math.max(0, (secondsLeft / (current.durationSeconds || 60)) * 100)}%`,
                }}
              />
            </div>
            <h2 className="mt-8 text-xl font-black">
              {current.prompt}{" "}
              <span className="text-sm text-slate-500">
                ({current.marks} marks)
              </span>
            </h2>
            {current.type === "mcq" ? (
              <div className="mt-5 space-y-3">
                {current.options.map((option) => (
                  <label
                    key={option}
                    className="flex gap-3 rounded-xl bg-slate-50 p-4"
                  >
                    <input
                      type="radio"
                      name={current.id}
                      value={option}
                      checked={answers[current.id] === option}
                      onChange={(event) =>
                        setAnswers({
                          ...answers,
                          [current.id]: event.target.value,
                        })
                      }
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            ) : (
              <textarea
                className="mt-5 min-h-48 w-full rounded-xl border p-4"
                value={answers[current.id] || ""}
                onChange={(event) =>
                  setAnswers({ ...answers, [current.id]: event.target.value })
                }
                placeholder="Type the team's agreed response"
              />
            )}
            <div className="mt-8 flex justify-between gap-3">
              <Button
                variant="outline"
                disabled={activeIndex === 0}
                onClick={() =>
                  setActiveIndex((index) => Math.max(0, index - 1))
                }
              >
                Back
              </Button>
              {activeIndex < sortedQuestions.length - 1 ? (
                <Button onClick={() => setActiveIndex((index) => index + 1)}>
                  Next
                </Button>
              ) : (
                <Button loading={busy} onClick={() => void submit()}>
                  Submit team answers
                </Button>
              )}
            </div>
          </section>
        )}
        {!started && accessVerified && eventId && questions.length === 0 && (
          <p className="rounded-2xl border bg-white p-5 text-slate-600">
            No participant questions are currently available.
          </p>
        )}
        <Link
          className="inline-flex font-bold text-blue-700"
          to={`/seminar/${seminarId}/live`}
        >
          Return to seminar audience page
        </Link>
      </div>
    </>
  );
}
