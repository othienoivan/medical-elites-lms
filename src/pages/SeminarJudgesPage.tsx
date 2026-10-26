import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import TutorLayout from "../components/layout/TutorLayout";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import useAuth from "../hooks/useAuth";
import {
  watchCommittee,
  watchSeminar,
  type CommitteeMember,
} from "../firebase/seminars";
import {
  releaseCompetitionEventResults,
  saveJudgeScore,
  updateCompetitionEventStatus,
  watchCompetitionEvents,
  watchJudgeScores,
  watchParticipants,
  type CompetitionEvent,
  type JudgeScore,
  type Participant,
} from "../firebase/seminarCompetition";

const field = "w-full rounded-xl border px-3 py-3";
export default function SeminarJudgesPage() {
  const { seminarId = "" } = useParams();
  const { currentUser, userProfile } = useAuth();
  const [events, setEvents] = useState<CompetitionEvent[]>([]),
    [teams, setTeams] = useState<Participant[]>([]),
    [scores, setScores] = useState<JudgeScore[]>([]),
    [committee, setCommittee] = useState<CommitteeMember[]>([]),
    [ownerUid, setOwnerUid] = useState("");
  const [eventId, setEventId] = useState(""),
    [teamId, setTeamId] = useState(""),
    [values, setValues] = useState<
      Record<string, { score: number; comment: string }>
    >({}),
    [criticalSafetyViolation, setCriticalSafetyViolation] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    const stops = [
      watchCompetitionEvents(seminarId, setEvents),
      watchParticipants(seminarId, setTeams),
      watchJudgeScores(seminarId, setScores),
      watchCommittee(seminarId, setCommittee),
    ];
    return () => stops.forEach((stop) => stop());
  }, [seminarId]);
  useEffect(
    () =>
      watchSeminar(
        seminarId,
        (seminar) => setOwnerUid(seminar?.ownerUid || ""),
        () => setOwnerUid(""),
      ),
    [seminarId],
  );
  const membership = committee.find(
    (member) => member.uid === currentUser?.uid && member.active,
  );
  const authorised =
    ownerUid === currentUser?.uid ||
    membership?.role === "Judge" ||
    membership?.role === "Competition and Assessment Coordinator" ||
    (userProfile as Record<string, unknown> | null)?.role === "admin";
  const event = events.find((item) => item.id === eventId);
  const team = teams.find((item) => item.id === teamId);
  const rubric = event?.rubric || [];
  const total = rubric.reduce(
    (sum, item) => sum + (values[item.criterion]?.score || 0),
    0,
  );
  const maximum = rubric.reduce((sum, item) => sum + item.maximum, 0);
  const eventScores = scores;
  if (!authorised)
    return (
      <TutorLayout
        title="Judges workspace"
        subtitle="Competition scoring and controlled result release"
      >
        <Card>
          <p className="font-bold text-red-700">
            Access requires event ownership or an active Judge or Competition
            and Assessment Coordinator assignment.
          </p>
          <Link
            className="mt-4 inline-flex font-bold text-blue-700"
            to={`/seminar/${seminarId}`}
          >
            Return to seminar
          </Link>
        </Card>
      </TutorLayout>
    );
  return (
    <TutorLayout
      title="Judges workspace"
      subtitle="Score theory and practical performance; release results only after the required judges have completed scoring."
    >
      <div className="mb-4 flex gap-3">
        <Link
          className="rounded-xl border px-4 py-3 font-bold"
          to={`/seminar/${seminarId}/competition`}
        >
          Competition control
        </Link>
        <Link
          className="rounded-xl border px-4 py-3 font-bold"
          to={`/seminar/${seminarId}/live`}
        >
          Public results
        </Link>
      </div>
      {message && (
        <p className="mb-4 rounded-xl bg-blue-50 p-4 font-semibold text-blue-900">
          {message}
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="text-xl font-black">Event control</h2>
          <p className="mt-1 text-sm text-slate-600">
            Starting an event opens it to teams and the public audience. Stopping it returns it to draft; completing it closes all new attempts.
          </p>
          <div className="mt-4 space-y-3">
            {events.map((item) => (
              <div key={item.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <b>{item.title}</b>
                    <p className="text-sm font-semibold capitalize text-slate-500">
                      Status: {item.status === "closed" ? "completed" : item.status}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={item.status === "live"}
                      onClick={async () => {
                        await updateCompetitionEventStatus(item.id, "live");
                        setMessage(`${item.title} started and is now available to participants and the audience.`);
                      }}
                    >
                      Start event
                    </Button>
                    <Button
                      variant="outline"
                      disabled={item.status !== "live"}
                      onClick={async () => {
                        await updateCompetitionEventStatus(item.id, "draft");
                        setMessage(`${item.title} stopped. New attempts are unavailable until it is restarted.`);
                      }}
                    >
                      Stop event
                    </Button>
                    <Button
                      variant="outline"
                      disabled={item.status === "closed"}
                      onClick={async () => {
                        await updateCompetitionEventStatus(item.id, "closed");
                        setMessage(`${item.title} marked as completed.`);
                      }}
                    >
                      Mark completed
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="text-xl font-black">Judge score sheet</h2>
          <select
            className={`${field} mt-4`}
            value={eventId}
            onChange={(e) => {
              setEventId(e.target.value);
              setTeamId("");
              setValues({});
            }}
          >
            <option value="">Select event</option>
            {events.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} ·{" "}
                {item.competitionType === "interdepartmental"
                  ? "Shared venue"
                  : item.department}
              </option>
            ))}
          </select>
          <select
            className={`${field} mt-3`}
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
          >
            <option value="">Select team</option>
            {teams
              .filter((item) => item.eventId === eventId)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.department}
                </option>
              ))}
          </select>
          {team && (
            <div className="mt-4 space-y-3">
              {rubric.map((criterion) => (
                <div
                  className="rounded-xl border p-3"
                  key={criterion.criterion}
                >
                  <div className="flex justify-between">
                    <b>{criterion.criterion}</b>
                    <span>/{criterion.maximum}</span>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-[100px_1fr]">
                    <input
                      className={field}
                      type="number"
                      min="0"
                      max={criterion.maximum}
                      value={values[criterion.criterion]?.score || 0}
                      onChange={(e) =>
                        setValues({
                          ...values,
                          [criterion.criterion]: {
                            score: Math.min(
                              criterion.maximum,
                              Number(e.target.value),
                            ),
                            comment: values[criterion.criterion]?.comment || "",
                          },
                        })
                      }
                    />
                    <input
                      className={field}
                      placeholder="Judge comment"
                      value={values[criterion.criterion]?.comment || ""}
                      onChange={(e) =>
                        setValues({
                          ...values,
                          [criterion.criterion]: {
                            score: values[criterion.criterion]?.score || 0,
                            comment: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                </div>
              ))}
              <label className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-900">
                <input
                  type="checkbox"
                  checked={criticalSafetyViolation}
                  onChange={(event) =>
                    setCriticalSafetyViolation(event.target.checked)
                  }
                />
                Critical safety violation observed — flag this performance for
                formal review regardless of the numerical score.
              </label>
              <div className="flex items-center justify-between">
                <b>
                  Total: {total}/{maximum}
                </b>
                <Button
                  onClick={async () => {
                    if (!currentUser || !event || !team || maximum <= 0) return;
                    await saveJudgeScore(seminarId, {
                      participantId: team.id,
                      eventId: event.id,
                      judgeUid: currentUser.uid,
                      judgeName: String(
                        (userProfile as Record<string, unknown> | null)
                          ?.fullName ||
                          currentUser.email ||
                          "Judge",
                      ),
                      total,
                      maximum,
                      criticalSafetyViolation,
                      checklist: rubric.map((criterion) => ({
                        ...criterion,
                        score: values[criterion.criterion]?.score || 0,
                        comment: values[criterion.criterion]?.comment || "",
                      })),
                    });
                    setMessage(
                      "Your score has been saved for result verification.",
                    );
                  }}
                >
                  Save judge score
                </Button>
              </div>
            </div>
          )}
        </Card>
        <Card>
          <h2 className="text-xl font-black">Result release</h2>
          <p className="mt-1 text-sm text-slate-600">
            Release only after every team has the required number of independent
            judge scores. Judges do not create or upload questions.
          </p>
          <div className="mt-4 space-y-3">
            {events.map((item) => {
              const eventTeams = teams.filter(
                (teamRow) => teamRow.eventId === item.id,
              );
              const ready =
                eventTeams.length > 0 &&
                eventTeams.every(
                  (teamRow) =>
                    scores.filter(
                      (score) =>
                        score.eventId === item.id &&
                        score.participantId === teamRow.id,
                    ).length >= (item.requiredJudges || 2),
                );
              return (
                <div key={item.id} className="rounded-xl border p-4">
                  <b>{item.title}</b>
                  <p className="text-sm text-slate-500">
                    {
                      eventScores.filter((score) => score.eventId === item.id)
                        .length
                    }{" "}
                    recorded score sheets · {ready ? "Ready" : "Incomplete"}
                  </p>
                  <Button
                    className="mt-3"
                    disabled={!ready || item.resultsReleased}
                    onClick={async () => {
                      await releaseCompetitionEventResults(item.id);
                      setMessage(`${item.title} results released.`);
                    }}
                  >
                    {item.resultsReleased
                      ? "Results released"
                      : "Release verified results"}
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </TutorLayout>
  );
}
