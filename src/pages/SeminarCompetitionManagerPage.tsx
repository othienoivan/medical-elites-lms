import { useEffect, useMemo, useState } from "react";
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
  addCompetitionEvent,
  updateCompetitionEventStatus,
  updateCompetitionEventRubric,
  updateCompetitionEventJudgeCount,
  updateCompetitionEventDuration,
  addParticipant,
  addSeminarQuestion,
  updateSeminarQuestion,
  deleteSeminarQuestion,
  addSeminarSession,
  aiMarkSeminarAnswerAttempt,
  markSeminarAnswerAttempt,
  grantParticipantExtraAttempt,
  grantAudienceExtraAttempt,
  saveJudgeScore,
  verifySeminarAttendance,
  watchSeminarAttendance,
  watchCompetitionEvents,
  watchJudgeScores,
  watchParticipants,
  watchParticipantResponses,
  watchSeminarQuestions,
  watchSeminarResponseSubmissions,
  watchSeminarSessions,
  type CompetitionEvent,
  type JudgeScore,
  type Participant,
  type SeminarAttendance,
  type SeminarQuestion,
  type SeminarQuestionAttempt,
  type SeminarParticipantResponse,
  type AiSeminarMarkingDraft,
  type SeminarSession,
} from "../firebase/seminarCompetition";
const field = "w-full rounded-xl border px-3 py-3";
const defaultRubric = [
  { criterion: "Content accuracy and completeness", maximum: 10 },
  { criterion: "Clinical reasoning and case application", maximum: 10 },
  { criterion: "Organisation of teach-back", maximum: 5 },
  { criterion: "Communication and audience engagement", maximum: 5 },
  { criterion: "Demonstration and explanation", maximum: 5 },
  { criterion: "Preparation and equipment organisation", maximum: 4 },
  { criterion: "Practical procedure sequence", maximum: 10 },
  { criterion: "Infection prevention and patient safety", maximum: 8 },
  { criterion: "Professionalism and patient-centred care", maximum: 4 },
  { criterion: "Team coordination", maximum: 4 },
];
const competitionDepartments = [
  "Nursing",
  "Midwifery",
  "Pharmacy",
  "Medical Laboratory",
  "Clinical Medicine",
] as const;
const attendanceRows = (rows: SeminarAttendance[]) =>
  rows.map((row) => ({
    Name: row.attendeeName,
    Email: row.attendeeEmail,
    Phone: row.phoneNumber,
    Programme: row.programme,
    Class: row.className,
    Session: row.sessionTitle,
    Status: row.status,
  }));
function downloadAttendanceCsv(rows: SeminarAttendance[]) {
  const data = attendanceRows(rows);
  const headings = Object.keys(
    data[0] || {
      Name: "",
      Email: "",
      Phone: "",
      Programme: "",
      Class: "",
      Session: "",
      Status: "",
    },
  );
  const csv = [
    headings.join(","),
    ...data.map((row) =>
      headings
        .map(
          (heading) =>
            `"${String(row[heading as keyof typeof row] || "").replaceAll('"', '""')}"`,
        )
        .join(","),
    ),
  ].join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "seminar-attendance.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}
async function downloadAttendanceXlsx(rows: SeminarAttendance[]) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(attendanceRows(rows)),
    "Attendance",
  );
  XLSX.writeFile(workbook, "seminar-attendance.xlsx");
}
async function downloadAttendancePdf(rows: SeminarAttendance[]) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape" });
  pdf.setFontSize(16);
  pdf.text("Seminar Attendance Register", 14, 16);
  pdf.setFontSize(8);
  let y = 25;
  attendanceRows(rows).forEach((row, index) => {
    const lines = pdf.splitTextToSize(
      `${index + 1}. ${row.Name} | ${row.Email} | ${row.Phone} | ${row.Programme} | ${row.Class} | ${row.Session} | ${row.Status}`,
      265,
    ) as string[];
    if (y + lines.length * 5 > 195) {
      pdf.addPage("a4", "landscape");
      y = 16;
    }
    pdf.text(lines, 14, y);
    y += lines.length * 5 + 2;
  });
  pdf.save("seminar-attendance.pdf");
}
export default function SeminarCompetitionManagerPage() {
  const { seminarId = "" } = useParams();
  const { currentUser, userProfile } = useAuth();
  const [events, setEvents] = useState<CompetitionEvent[]>([]),
    [people, setPeople] = useState<Participant[]>([]),
    [scores, setScores] = useState<JudgeScore[]>([]),
    [sessions, setSessions] = useState<SeminarSession[]>([]),
    [attendance, setAttendance] = useState<SeminarAttendance[]>([]),
    [questions, setQuestions] = useState<SeminarQuestion[]>([]),
    [participantResponses, setParticipantResponses] = useState<
      SeminarParticipantResponse[]
    >([]);
  const [responseAttempts, setResponseAttempts] = useState<
      SeminarQuestionAttempt[]
    >([]),
    [markDrafts, setMarkDrafts] = useState<
      Record<string, { score: string; maximum: string; feedback: string }>
    >({}),
    [aiDrafts, setAiDrafts] = useState<Record<string, AiSeminarMarkingDraft>>(
      {},
    ),
    [aiBusyAttempt, setAiBusyAttempt] = useState("");
  const [committee, setCommittee] = useState<CommitteeMember[]>([]),
    [ownerUid, setOwnerUid] = useState("");
  const [eventTitle, setEventTitle] = useState(""),
    [eventDurationMinutes, setEventDurationMinutes] = useState(20),
    [departmentFilter, setDepartmentFilter] = useState<string>(
      competitionDepartments[0],
    ),
    [competitionType, setCompetitionType] = useState<
      "departmental" | "interdepartmental"
    >("departmental"),
    [eventDepartment, setEventDepartment] = useState<string>(
      competitionDepartments[0],
    ),
    [person, setPerson] = useState({
      eventId: "",
      name: "",
      department: "Nursing",
      category: "Departmental",
      membersText: "",
      accessCode: "",
    }),
    [selected, setSelected] = useState(""),
    [criteria, setCriteria] = useState(
      defaultRubric.map((item) => ({ ...item, score: 0, comment: "" })),
    ),
    [rubricDrafts, setRubricDrafts] = useState<Record<string, string>>({}),
    [session, setSession] = useState({
      title: "",
      date: "",
      startTime: "",
      status: "open" as SeminarSession["status"],
    }),
    [question, setQuestion] = useState({
      eventId: "",
      type: "mcq" as SeminarQuestion["type"],
      prompt: "",
      optionsText: "",
      correctOption: "",
      markingGuide: "",
      marks: 1,
      durationSeconds: 60,
    }),
    [editingQuestionId, setEditingQuestionId] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => {
    const un = [
      watchCompetitionEvents(seminarId, setEvents),
      watchParticipants(seminarId, setPeople),
      watchJudgeScores(seminarId, setScores),
      watchSeminarSessions(seminarId, setSessions),
      watchSeminarAttendance(seminarId, setAttendance),
      watchSeminarQuestions(seminarId, setQuestions),
      watchSeminarResponseSubmissions(seminarId, setResponseAttempts),
      watchParticipantResponses(seminarId, setParticipantResponses),
    ];
    return () => un.forEach((x) => x());
  }, [seminarId]);
  useEffect(() => {
    const memberWatch = watchCommittee(seminarId, setCommittee);
    const seminarWatch = watchSeminar(
      seminarId,
      (value) => setOwnerUid(value?.ownerUid || ""),
      () => setOwnerUid(""),
    );
    return () => {
      memberWatch();
      seminarWatch();
    };
  }, [seminarId]);
  const canVerifyAttendance =
    ownerUid === currentUser?.uid ||
    (userProfile as Record<string, unknown> | null)?.role === "admin" ||
    committee.some(
      (member) =>
        member.uid === currentUser?.uid &&
        member.active &&
        member.role === "Registration and Attendance Coordinator",
    );
  const current = people.find((x) => x.id === selected);
  const currentEvent = events.find((event) => event.id === current?.eventId);
  useEffect(() => {
    const rubric = currentEvent?.rubric?.length
      ? currentEvent.rubric
      : defaultRubric;
    setCriteria(rubric.map((item) => ({ ...item, score: 0, comment: "" })));
  }, [currentEvent?.id, currentEvent?.rubric]);
  const total = criteria.reduce((s, x) => s + x.score, 0),
    maximum = criteria.reduce((s, x) => s + x.maximum, 0);
  const leaderboard = useMemo(
    () =>
      people
        .map((p) => {
          const js = scores.filter((s) => s.participantId === p.id);
          const requiredJudges =
            events.find((event) => event.id === p.eventId)?.requiredJudges || 2;
          return {
            p,
            js,
            official:
              js.length >= requiredJudges
                ? js
                    .slice(0, requiredJudges)
                    .reduce((n, s) => n + (s.total / s.maximum) * 100, 0) /
                  requiredJudges
                : null,
            requiredJudges,
          };
        })
        .sort((a, b) => (b.official ?? -1) - (a.official ?? -1)),
    [people, scores, events],
  );
  const activeMembership = committee.find(
    (member) => member.uid === currentUser?.uid && member.active,
  );
  if (activeMembership?.role === "Judge") {
    return (
      <TutorLayout
        title="Seminar Competition Control"
        subtitle="Judges use a separate scoring workspace."
      >
        <Card>
          <p className="font-semibold">
            Judges score teams and release verified results; question
            preparation remains with the Departmental Track Coordinator.
          </p>
          <Link
            className="mt-4 inline-flex rounded-xl bg-blue-700 px-5 py-3 font-bold text-white"
            to={`/seminar/${seminarId}/judges`}
          >
            Open judges workspace
          </Link>
        </Card>
      </TutorLayout>
    );
  }
  async function submitJudge() {
    if (!currentUser || !current) return;
    await saveJudgeScore(seminarId, {
      participantId: current.id,
      eventId: current.eventId,
      judgeUid: currentUser.uid,
      judgeName: String(
        (userProfile as Record<string, unknown> | null)?.fullName ||
          currentUser.email ||
          "Judge",
      ),
      total,
      maximum,
      checklist: criteria,
    });
    setMessage("Judge score and checklist published.");
  }
  return (
    <TutorLayout
      title="Seminar Competition Control"
      subtitle="Manage events, participant questions, attendance, judge scoring and the public leaderboard."
    >
      <div className="mb-5 flex flex-wrap gap-3">
        <Link
          className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-3 font-bold text-amber-900"
          to={`/seminar/${seminarId}/judges`}
        >
          Open judges workspace
        </Link>
        <Link
          className="rounded-xl bg-blue-700 px-5 py-3 font-bold text-white"
          to={`/seminar/${seminarId}/live`}
          target="_blank"
        >
          Open public leaderboard
        </Link>
        <Button
          variant="outline"
          onClick={async () => {
            const url = `${window.location.origin}/seminar/${seminarId}/live`;
            await navigator.clipboard.writeText(url);
            setMessage("Attendance and results link copied.");
          }}
        >
          Copy attendance/results link
        </Button>
        <Link
          className="rounded-xl border px-5 py-3 font-bold"
          to={`/seminar/${seminarId}`}
        >
          Back to seminar management
        </Link>
      </div>
      {message && (
        <p className="mb-4 rounded-xl bg-blue-50 p-4 font-semibold text-blue-900">
          {message}
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="text-xl font-black">Events and participants</h2>
          <label className="mt-4 block text-sm font-bold">
            Department workspace
          </label>
          <select
            className={`${field} mt-2`}
            value={departmentFilter}
            onChange={(event) => setDepartmentFilter(event.target.value)}
          >
            {competitionDepartments.map((department) => (
              <option key={department}>{department}</option>
            ))}
            <option value="Interdepartmental">
              Interdepartmental final — shared venue
            </option>
          </select>
          <p className="mt-2 text-sm text-slate-600">
            Departmental events and question sets are separated by venue. The
            interdepartmental final on 8 November uses the shared venue.
          </p>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              await addCompetitionEvent(seminarId, {
                title: eventTitle,
                status: "draft",
                order: events.length + 1,
                requiredJudges: 2,
                durationSeconds: eventDurationMinutes * 60,
                competitionType,
                department:
                  competitionType === "departmental" ? eventDepartment : "",
                rubric: defaultRubric,
                rubricMaximum: defaultRubric.reduce(
                  (sum, item) => sum + item.maximum,
                  0,
                ),
              });
              setEventTitle("");
            }}
          >
            <input
              className={field}
              required
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="Event name"
            />
            <select
              className={field}
              value={competitionType}
              onChange={(event) =>
                setCompetitionType(
                  event.target.value as "departmental" | "interdepartmental",
                )
              }
            >
              <option value="departmental">Departmental competition</option>
              <option value="interdepartmental">
                Interdepartmental competition
              </option>
            </select>
            {competitionType === "departmental" && (
              <select
                className={field}
                value={eventDepartment}
                onChange={(event) => setEventDepartment(event.target.value)}
              >
                {competitionDepartments.map((department) => (
                  <option key={department}>{department}</option>
                ))}
              </select>
            )}
            <label className="block text-sm font-bold">
              Whole event time (minutes)
              <input
                className={`${field} mt-2`}
                type="number"
                min="1"
                max="240"
                value={eventDurationMinutes}
                onChange={(event) =>
                  setEventDurationMinutes(Number(event.target.value))
                }
              />
            </label>
            <Button type="submit">Add event</Button>
          </form>
          <div className="mt-4 space-y-2">
            {events
              .filter((item) =>
                departmentFilter === "Interdepartmental"
                  ? item.competitionType === "interdepartmental"
                  : item.competitionType !== "interdepartmental" &&
                    item.department === departmentFilter,
              )
              .map((item) => (
                <div className="rounded-xl bg-slate-50 p-3" key={item.id}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <b>{item.title}</b>
                      <p className="text-xs font-semibold text-blue-700">
                        {item.competitionType === "interdepartmental"
                          ? "Interdepartmental · one team from each of the five departments · five members per team"
                          : `Departmental · ${item.department || "Department not set"} · three teams of five`}
                      </p>
                      <p className="text-xs text-slate-500">
                        Theory contributes 35 marks; the approved judge rubric
                        contributes 65 marks.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        aria-label={`${item.title} required judges`}
                        className="rounded-lg border p-2"
                        value={item.requiredJudges || 2}
                        onChange={(event) =>
                          void updateCompetitionEventJudgeCount(
                            item.id,
                            Number(event.target.value) as 1 | 2,
                          )
                        }
                      >
                        <option value={1}>One judge</option>
                        <option value={2}>Two judges</option>
                      </select>
                      <select
                        className="rounded-lg border p-2"
                        value={item.status}
                        onChange={(event) =>
                          void updateCompetitionEventStatus(
                            item.id,
                            event.target.value as CompetitionEvent["status"],
                          )
                        }
                      >
                        <option value="draft">Draft</option>
                        <option value="live">Live</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                  </div>
                  <label className="mt-3 block text-sm font-bold">
                    Whole event time (minutes)
                    <input
                      className={`${field} mt-2 bg-white`}
                      type="number"
                      min="1"
                      max="240"
                      defaultValue={Math.round(
                        (item.durationSeconds || 1200) / 60,
                      )}
                      onBlur={(event) =>
                        void updateCompetitionEventDuration(
                          item.id,
                          Number(event.target.value) * 60,
                        )
                      }
                    />
                  </label>
                  <textarea
                    className={`${field} mt-3 min-h-28 bg-white`}
                    value={
                      rubricDrafts[item.id] ??
                      (item.rubric?.length ? item.rubric : defaultRubric)
                        .map(
                          (criterion) =>
                            `${criterion.criterion} | ${criterion.maximum}`,
                        )
                        .join("\n")
                    }
                    onChange={(event) =>
                      setRubricDrafts({
                        ...rubricDrafts,
                        [item.id]: event.target.value,
                      })
                    }
                    aria-label={`${item.title} checklist rubric`}
                  />
                  <Button
                    className="mt-2"
                    variant="outline"
                    onClick={async () => {
                      const lines = (rubricDrafts[item.id] ?? "")
                        .split("\n")
                        .map((line) => line.trim())
                        .filter(Boolean);
                      const rubric = lines.map((line) => {
                        const [criterion, maximum] = line
                          .split("|")
                          .map((value) => value.trim());
                        return { criterion, maximum: Number(maximum) };
                      });
                      if (
                        !rubric.length ||
                        rubric.some(
                          (entry) =>
                            !entry.criterion ||
                            !Number.isFinite(entry.maximum) ||
                            entry.maximum <= 0,
                        )
                      ) {
                        setMessage(
                          "Use one rubric criterion per line in the format: Criterion | Maximum mark.",
                        );
                        return;
                      }
                      await updateCompetitionEventRubric(item.id, rubric);
                      setMessage("The 65-mark judge rubric has been saved.");
                    }}
                  >
                    Save checklist / rubric
                  </Button>
                  <Button
                    className="ml-2 mt-2"
                    variant="outline"
                    onClick={async () => {
                      await updateCompetitionEventRubric(
                        item.id,
                        defaultRubric,
                      );
                      setRubricDrafts({
                        ...rubricDrafts,
                        [item.id]: defaultRubric
                          .map(
                            (criterion) =>
                              `${criterion.criterion} | ${criterion.maximum}`,
                          )
                          .join("\n"),
                      });
                      setMessage(
                        `Approved 10-criterion, 65-mark rubric applied to ${item.title}.`,
                      );
                    }}
                  >
                    Apply approved 65-mark rubric
                  </Button>
                </div>
              ))}
          </div>
          <form
            className="mt-5 grid gap-3 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const selectedEvent = events.find(
                (event) => event.id === person.eventId,
              );
              if (!selectedEvent) return;
              const members = person.membersText
                .split("\n")
                .map((name) => ({ name: name.trim() }))
                .filter((member) => member.name);
              if (members.length !== 5) {
                setMessage(
                  "Enter exactly five team-member names, one per line.",
                );
                return;
              }
              if (person.accessCode.trim().length < 6) {
                setMessage(
                  "Set a team access code containing at least six characters.",
                );
                return;
              }
              const eventTeams = people.filter(
                (team) => team.eventId === selectedEvent.id,
              );
              if (
                selectedEvent.competitionType === "departmental" &&
                eventTeams.length >= 3
              ) {
                setMessage(
                  "A departmental competition is limited to three teams of five.",
                );
                return;
              }
              const department =
                selectedEvent.competitionType === "departmental"
                  ? selectedEvent.department || person.department
                  : person.department;
              if (
                selectedEvent.competitionType === "interdepartmental" &&
                eventTeams.some((team) => team.department === department)
              ) {
                setMessage(
                  `${department} already has a representative team in this interdepartmental competition.`,
                );
                return;
              }
              if (
                selectedEvent.competitionType === "interdepartmental" &&
                eventTeams.length >= 5
              ) {
                setMessage(
                  "The five departmental representative teams have already been selected.",
                );
                return;
              }
              await addParticipant(seminarId, {
                eventId: person.eventId,
                name: person.name,
                department,
                category:
                  selectedEvent.competitionType === "interdepartmental"
                    ? "Interdepartmental"
                    : "Departmental",
                members,
                accessCode: person.accessCode,
              });
              setPerson({
                ...person,
                name: "",
                membersText: "",
                accessCode: "",
              });
              setMessage(
                "Five-member team saved. Give its access code privately to the team for the shared computer.",
              );
            }}
          >
            <select
              required
              className={field}
              value={person.eventId}
              onChange={(e) =>
                setPerson({ ...person, eventId: e.target.value })
              }
            >
              <option value="">Select event</option>
              {events
                .filter((item) =>
                  departmentFilter === "Interdepartmental"
                    ? item.competitionType === "interdepartmental"
                    : item.department === departmentFilter,
                )
                .map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.title}
                  </option>
                ))}
            </select>
            <input
              required
              className={field}
              value={person.name}
              onChange={(e) => setPerson({ ...person, name: e.target.value })}
              placeholder="Participant/team name"
            />
            {events.find((event) => event.id === person.eventId)
              ?.competitionType === "interdepartmental" && (
              <select
                className={field}
                value={person.department}
                onChange={(e) =>
                  setPerson({ ...person, department: e.target.value })
                }
              >
                {competitionDepartments.map((department) => (
                  <option key={department}>{department}</option>
                ))}
              </select>
            )}
            <textarea
              required
              className={`${field} min-h-36 sm:col-span-2`}
              value={person.membersText}
              onChange={(event) =>
                setPerson({ ...person, membersText: event.target.value })
              }
              placeholder={
                "Exactly five manually selected members\nFirst member's full name\nSecond member's full name"
              }
            />
            <input
              required
              minLength={6}
              className={field}
              value={person.accessCode}
              onChange={(event) =>
                setPerson({ ...person, accessCode: event.target.value })
              }
              placeholder="Private team access code (minimum 6 characters)"
            />
            <p className="text-sm text-slate-600 sm:col-span-2">
              Only names are stored on the roster. Each team receives a private
              code for its shared computer, agrees on each response and submits
              once.
            </p>
            <Button type="submit">Save five-member team</Button>
          </form>
          <div className="mt-5 space-y-2">
            {leaderboard.map((x, i) => (
              <div
                key={x.p.id}
                className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-left"
              >
                <button onClick={() => setSelected(x.p.id)} className="min-w-0 flex-1 text-left">
                  <b>
                    {i + 1}. {x.p.name}
                  </b>
                  <small className="block text-slate-500">
                    {x.p.department} · {x.p.members?.length || 0}/5 members
                  </small>
                  {x.p.members?.length ? (
                    <small className="mt-1 block text-slate-500">
                      {x.p.members.map((member) => member.name).join(", ")}
                    </small>
                  ) : null}
                </button>
                <div className="flex items-center gap-3">
                  <b>
                    {x.official == null
                      ? `${x.js.length}/${x.requiredJudges} judge${x.requiredJudges === 1 ? "" : "s"}`
                      : `${x.official.toFixed(1)}%`}
                  </b>
                  <Button
                    variant="outline"
                    onClick={async () => {
                      await grantParticipantExtraAttempt(
                        seminarId,
                        x.p.eventId,
                        x.p.id,
                      );
                      setMessage(`One extra attempt granted to ${x.p.name}.`);
                    }}
                  >
                    Grant extra attempt
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="text-xl font-black">Judge scoring</h2>
          <select
            className={`${field} mt-4`}
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Select participant</option>
            {people.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          {current && (
            <div className="mt-4 space-y-3">
              {criteria.map((c, i) => (
                <div className="rounded-xl border p-3" key={c.criterion}>
                  <div className="flex justify-between">
                    <b>{c.criterion}</b>
                    <span>/{c.maximum}</span>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-[100px_1fr]">
                    <input
                      className={field}
                      type="number"
                      min="0"
                      max={c.maximum}
                      value={c.score}
                      onChange={(e) =>
                        setCriteria((v) =>
                          v.map((x, j) =>
                            j === i
                              ? {
                                  ...x,
                                  score: Math.min(
                                    Number(e.target.value),
                                    x.maximum,
                                  ),
                                }
                              : x,
                          ),
                        )
                      }
                    />
                    <input
                      className={field}
                      value={c.comment}
                      onChange={(e) =>
                        setCriteria((v) =>
                          v.map((x, j) =>
                            j === i ? { ...x, comment: e.target.value } : x,
                          ),
                        )
                      }
                      placeholder="Judge comment"
                    />
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between">
                <b className="text-xl">
                  Total: {total}/{maximum}
                </b>
                <Button onClick={() => void submitJudge()}>
                  Publish judge score
                </Button>
              </div>
              <p className="text-sm text-slate-500">
                Each signed-in judge can publish one score per participant.
                Their latest score replaces their earlier one.
              </p>
            </div>
          )}
        </Card>
        <Card>
          <h2 className="text-xl font-black">Set questions in the browser</h2>
          <p className="mt-1 text-sm text-slate-600">
            MCQs are marked automatically. Short and long answers retain the
            browser-authored marking guide for committee review.
          </p>
          <form
            className="mt-4 space-y-3"
            onSubmit={async (event) => {
              event.preventDefault();
              const options =
                question.type === "mcq"
                  ? question.optionsText
                      .split("\n")
                      .map((value) => value.trim())
                      .filter(Boolean)
                  : [];
              if (question.type === "mcq" && options.length < 2) {
                setMessage("Enter at least two MCQ options, one per line.");
                return;
              }
              const payload = {
                eventId: question.eventId,
                type: question.type,
                prompt: question.prompt,
                options,
                correctOption:
                  question.type === "mcq" ? question.correctOption : "",
                markingGuide: question.markingGuide,
                marks: question.marks,
                durationSeconds: question.durationSeconds,
                order: editingQuestionId
                  ? questions.find((item) => item.id === editingQuestionId)
                      ?.order || 1
                  : questions.filter(
                      (item) => item.eventId === question.eventId,
                    ).length + 1,
              };
              if (editingQuestionId)
                await updateSeminarQuestion(editingQuestionId, payload);
              else await addSeminarQuestion(seminarId, payload);
              setQuestion({
                ...question,
                prompt: "",
                optionsText: "",
                correctOption: "",
                markingGuide: "",
              });
              setEditingQuestionId("");
              setMessage(
                editingQuestionId
                  ? "Question updated."
                  : "Question and marking guide saved.",
              );
            }}
          >
            <select
              required
              className={field}
              value={question.eventId}
              onChange={(event) =>
                setQuestion({ ...question, eventId: event.target.value })
              }
            >
              <option value="">Select competition event</option>
              {events.map(
                (item) =>
                  (departmentFilter === "Interdepartmental"
                    ? item.competitionType === "interdepartmental"
                    : item.department === departmentFilter) && (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ),
              )}
            </select>
            <select
              className={field}
              value={question.type}
              onChange={(event) =>
                setQuestion({
                  ...question,
                  type: event.target.value as SeminarQuestion["type"],
                })
              }
            >
              <option value="mcq">Multiple-choice question</option>
              <option value="short-answer">Short-answer question</option>
              <option value="long-answer">Long-answer question</option>
            </select>
            <textarea
              required
              className={`${field} min-h-28`}
              value={question.prompt}
              onChange={(event) =>
                setQuestion({ ...question, prompt: event.target.value })
              }
              placeholder="Question text"
            />
            {question.type === "mcq" && (
              <>
                <textarea
                  required
                  className={`${field} min-h-28`}
                  value={question.optionsText}
                  onChange={(event) =>
                    setQuestion({
                      ...question,
                      optionsText: event.target.value,
                    })
                  }
                  placeholder={"Enter one option per line\nOption A\nOption B"}
                />
                <input
                  required
                  className={field}
                  value={question.correctOption}
                  onChange={(event) =>
                    setQuestion({
                      ...question,
                      correctOption: event.target.value,
                    })
                  }
                  placeholder="Correct option — copy it exactly"
                />
              </>
            )}
            <textarea
              required
              className={`${field} min-h-28`}
              value={question.markingGuide}
              onChange={(event) =>
                setQuestion({ ...question, markingGuide: event.target.value })
              }
              placeholder="Marking guide / expected answer"
            />
            <input
              required
              className={field}
              type="number"
              min="0.5"
              step="0.5"
              value={question.marks}
              onChange={(event) =>
                setQuestion({ ...question, marks: Number(event.target.value) })
              }
              placeholder="Marks"
            />
            <label className="block text-sm font-bold">
              Time for this question (seconds)
              <input
                required
                className={`${field} mt-2`}
                type="number"
                min="10"
                max="1800"
                value={question.durationSeconds}
                onChange={(event) =>
                  setQuestion({
                    ...question,
                    durationSeconds: Number(event.target.value),
                  })
                }
              />
            </label>
            <p className="rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-900">
              This question is part of the timed team question set and is
              available only through the Participants page while the event is
              live.
            </p>
            <div className="flex gap-2">
              <Button type="submit">
                {editingQuestionId ? "Update question" : "Save question"}
              </Button>
              {editingQuestionId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingQuestionId("");
                    setQuestion({
                      ...question,
                      prompt: "",
                      optionsText: "",
                      correctOption: "",
                      markingGuide: "",
                    });
                  }}
                >
                  Cancel edit
                </Button>
              )}
            </div>
          </form>
          <p className="mt-4 text-sm font-semibold text-slate-600">
            {questions.length} browser-authored question
            {questions.length === 1 ? "" : "s"}
          </p>
          <div className="mt-4 space-y-2">
            {questions
              .filter((item) => {
                const event = events.find((row) => row.id === item.eventId);
                return departmentFilter === "Interdepartmental"
                  ? event?.competitionType === "interdepartmental"
                  : event?.department === departmentFilter;
              })
              .sort((a, b) => (a.order || 0) - (b.order || 0))
              .map((item) => (
                <div key={item.id} className="rounded-xl border p-3">
                  <p className="font-bold">
                    {item.order || 1}. {item.prompt}
                  </p>
                  <p className="text-xs text-slate-500">
                    {events.find((event) => event.id === item.eventId)?.title ||
                      "Event"}{" "}
                    · {item.type} · {item.marks} mark
                    {item.marks === 1 ? "" : "s"} · {item.durationSeconds || 60}{" "}
                    seconds
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setEditingQuestionId(item.id);
                        setQuestion({
                          eventId: item.eventId,
                          type: item.type,
                          prompt: item.prompt,
                          optionsText: item.options.join("\n"),
                          correctOption: item.correctOption,
                          markingGuide: item.markingGuide,
                          marks: item.marks,
                          durationSeconds: item.durationSeconds || 60,
                        });
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={async () => {
                        if (
                          !window.confirm(
                            "Delete this question? Existing submitted answers will remain in the audit record.",
                          )
                        )
                          return;
                        await deleteSeminarQuestion(item.id);
                        if (editingQuestionId === item.id)
                          setEditingQuestionId("");
                        setMessage("Question deleted.");
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
          </div>
        </Card>
        <Card>
          <h2 className="text-xl font-black">Participant-submitted answers</h2>
          <p className="mt-1 text-sm text-slate-600">
            Responses appear automatically when participants submit them from
            the Participants page. Committee members do not retype answers.
          </p>
          <div className="mt-4 space-y-2">
            {participantResponses.map((item) => (
              <div key={item.id} className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold">
                  {item.participantName} ·{" "}
                  {item.department || "Department not recorded"}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {item.questionPrompt}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm">
                  <strong>Answer:</strong> {item.response}
                </p>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="text-xl font-black">Public challenge attempts</h2>
          <p className="mt-1 text-sm text-slate-600">
            Grant a replacement attempt only when an audience member exited accidentally or submitted prematurely.
          </p>
          <div className="mt-4 space-y-3">
            {responseAttempts.map((attempt) => (
              <div key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
                <div>
                  <b>{attempt.participantName}</b>
                  <p className="text-sm text-slate-500">{attempt.department || "Department not recorded"} · {attempt.score}/{attempt.maximum}</p>
                </div>
                <Button
                  variant="outline"
                  onClick={async () => {
                    await grantAudienceExtraAttempt(seminarId, attempt.eventId, attempt.userId);
                    setMessage(`One extra public challenge attempt granted to ${attempt.participantName}.`);
                  }}
                >
                  Grant extra challenge attempt
                </Button>
              </div>
            ))}
            {responseAttempts.length === 0 && <p className="text-sm text-slate-500">No public challenge attempts recorded.</p>}
          </div>
        </Card>
        {false && (
          <Card>
            <h2 className="text-xl font-black">
              Review written audience answers
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Use the saved marking guide, enter the final combined score, and
              publish it to the audience leaderboard.
            </p>
            <div className="mt-4 space-y-4">
              {responseAttempts
                .filter((attempt) => attempt.pendingSubjective)
                .map((attempt) => {
                  const eventQuestions = questions.filter(
                    (question) => question.eventId === attempt.eventId,
                  );
                  const totalMarks = eventQuestions.reduce(
                    (sum, question) => sum + question.marks,
                    0,
                  );
                  const draft = markDrafts[attempt.id] || {
                    score: String(attempt.score || ""),
                    maximum: String(totalMarks || attempt.maximum || ""),
                    feedback: attempt.feedback || "",
                  };
                  return (
                    <div key={attempt.id} className="rounded-xl border p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="font-black">{attempt.participantName}</h3>
                        <Button
                          variant="outline"
                          onClick={async () => {
                            await grantAudienceExtraAttempt(
                              seminarId,
                              attempt.eventId,
                              attempt.userId,
                            );
                            setMessage(`One extra public challenge attempt granted to ${attempt.participantName}.`);
                          }}
                        >
                          Grant extra challenge attempt
                        </Button>
                      </div>
                      <p className="text-sm text-slate-500">
                        {attempt.department || "Department not recorded"} ·{" "}
                        {events.find((item) => item.id === attempt.eventId)
                          ?.title || "Event"}
                      </p>
                      <div className="mt-3 space-y-3">
                        {eventQuestions.map((question, index) => (
                          <div
                            key={question.id}
                            className="rounded-lg bg-slate-50 p-3"
                          >
                            <p className="font-bold">
                              {index + 1}. {question.prompt}
                            </p>
                            <p className="mt-2">
                              <strong>Answer:</strong>{" "}
                              {attempt.answers?.[question.id] || "No response"}
                            </p>
                            <details className="mt-2">
                              <summary className="cursor-pointer text-sm font-bold text-blue-700">
                                View marking guide
                              </summary>
                              <p className="mt-2 whitespace-pre-wrap text-sm">
                                {question.markingGuide}
                              </p>
                            </details>
                          </div>
                        ))}
                      </div>
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <input
                          className={field}
                          type="number"
                          min="0"
                          value={draft.score}
                          onChange={(event) =>
                            setMarkDrafts({
                              ...markDrafts,
                              [attempt.id]: {
                                ...draft,
                                score: event.target.value,
                              },
                            })
                          }
                          placeholder="Final score"
                        />
                        <input
                          className={field}
                          type="number"
                          min="1"
                          value={draft.maximum}
                          onChange={(event) =>
                            setMarkDrafts({
                              ...markDrafts,
                              [attempt.id]: {
                                ...draft,
                                maximum: event.target.value,
                              },
                            })
                          }
                          placeholder="Total marks"
                        />
                      </div>
                      <textarea
                        className={`${field} mt-3 min-h-24`}
                        value={draft.feedback}
                        onChange={(event) =>
                          setMarkDrafts({
                            ...markDrafts,
                            [attempt.id]: {
                              ...draft,
                              feedback: event.target.value,
                            },
                          })
                        }
                        placeholder="Feedback or corrections"
                      />
                      {aiDrafts[attempt.id] && (
                        <div className="mt-3 rounded-xl border border-cyan-200 bg-cyan-50 p-4">
                          <p className="font-black text-cyan-950">
                            AI draft — committee review required
                          </p>
                          <p className="mt-1 text-sm text-cyan-900">
                            {aiDrafts[attempt.id].usedMarkingGuides
                              ? "The saved marking guides were used as the authoritative standard."
                              : "One or more questions had no marking guide; the AI used a provisional medically accurate standard for those items."}
                          </p>
                          <div className="mt-3 space-y-2">
                            {aiDrafts[attempt.id].questionMarks.map(
                              (item, index) => (
                                <div
                                  key={item.questionId}
                                  className="rounded-lg bg-white p-3 text-sm"
                                >
                                  <strong>
                                    {index + 1}. {item.marksAwarded}/
                                    {item.maximumMarks}
                                  </strong>
                                  <p className="mt-1 line-clamp-2 text-slate-600">
                                    {item.prompt}
                                  </p>
                                  <p className="mt-1">{item.feedback}</p>
                                </div>
                              ),
                            )}
                          </div>
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap gap-3">
                        <Button
                          variant="outline"
                          disabled={aiBusyAttempt === attempt.id}
                          onClick={async () => {
                            try {
                              setAiBusyAttempt(attempt.id);
                              setMessage(
                                "AI is reviewing the submission. Long answers may take several minutes...",
                              );
                              const aiDraft = await aiMarkSeminarAnswerAttempt(
                                attempt.id,
                              );
                              setAiDrafts((current) => ({
                                ...current,
                                [attempt.id]: aiDraft,
                              }));
                              setMarkDrafts((current) => ({
                                ...current,
                                [attempt.id]: {
                                  score: String(aiDraft.score),
                                  maximum: String(aiDraft.maximum),
                                  feedback: aiDraft.feedback,
                                },
                              }));
                              setMessage(
                                "AI draft completed. Review and edit it before publishing the score.",
                              );
                            } catch (error) {
                              const detail =
                                error instanceof Error
                                  ? error.message
                                  : "AI marking could not be completed.";
                              setMessage(
                                detail.includes("deadline-exceeded") ||
                                  detail
                                    .toLowerCase()
                                    .includes("deadline exceeded")
                                  ? "AI marking exceeded nine minutes. No official score was published; review the work manually or try again."
                                  : detail,
                              );
                            } finally {
                              setAiBusyAttempt("");
                            }
                          }}
                        >
                          {aiBusyAttempt === attempt.id
                            ? "AI is marking..."
                            : "AI-assisted marking"}
                        </Button>
                        <Button
                          disabled={
                            !draft.score ||
                            !draft.maximum ||
                            aiBusyAttempt === attempt.id
                          }
                          onClick={async () => {
                            await markSeminarAnswerAttempt({
                              attemptId: attempt.id,
                              score: Number(draft.score),
                              maximum: Number(draft.maximum),
                              feedback: draft.feedback,
                            });
                            setMessage(
                              "Reviewed score published and the audience leaderboard updated.",
                            );
                          }}
                        >
                          Publish reviewed score
                        </Button>
                      </div>
                    </div>
                  );
                })}
              {responseAttempts.filter((attempt) => attempt.pendingSubjective)
                .length === 0 && (
                <p className="text-sm text-slate-500">
                  No written responses are awaiting review.
                </p>
              )}
            </div>
          </Card>
        )}
        <Card>
          <h2 className="text-xl font-black">
            Sessions and verified attendance
          </h2>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault();
              await addSeminarSession(seminarId, session);
              setSession({ ...session, title: "" });
              setMessage("Attendance session published.");
            }}
          >
            <input
              required
              className={field}
              value={session.title}
              onChange={(event) =>
                setSession({ ...session, title: event.target.value })
              }
              placeholder="Session title"
            />
            <input
              required
              className={field}
              type="date"
              value={session.date}
              onChange={(event) =>
                setSession({ ...session, date: event.target.value })
              }
            />
            <input
              className={field}
              type="time"
              value={session.startTime}
              onChange={(event) =>
                setSession({ ...session, startTime: event.target.value })
              }
            />
            <select
              className={field}
              value={session.status}
              onChange={(event) =>
                setSession({
                  ...session,
                  status: event.target.value as SeminarSession["status"],
                })
              }
            >
              <option value="scheduled">Scheduled</option>
              <option value="open">Open for registration</option>
              <option value="closed">Closed</option>
            </select>
            <Button type="submit">Create session</Button>
          </form>
          <div className="mt-5 space-y-3">
            {sessions.map((item) => (
              <div key={item.id} className="rounded-xl border p-3">
                <b>{item.title}</b>
                <p className="text-sm text-slate-500">
                  {item.date} {item.startTime} · {item.status}
                </p>
              </div>
            ))}
          </div>
          <h3 className="mt-6 font-black">Attendance awaiting verification</h3>
          <p className="mt-1 text-sm text-slate-600">
            Only the seminar owner or the Registration and Attendance
            Coordinator can confirm these records.
          </p>
          {canVerifyAttendance && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={!attendance.length}
                onClick={() => void downloadAttendancePdf(attendance)}
              >
                Download PDF
              </Button>
              <Button
                variant="outline"
                disabled={!attendance.length}
                onClick={() => void downloadAttendanceXlsx(attendance)}
              >
                Download XLSX
              </Button>
              <Button
                variant="outline"
                disabled={!attendance.length}
                onClick={() => downloadAttendanceCsv(attendance)}
              >
                Download CSV
              </Button>
            </div>
          )}
          <div className="mt-3 space-y-3">
            {attendance.map((record) => (
              <div key={record.id} className="rounded-xl border p-3">
                <b>{record.attendeeName}</b>
                <p className="text-sm text-slate-500">
                  {record.attendeeEmail} · {record.phoneNumber || "No phone"}
                </p>
                <p className="text-sm text-slate-500">
                  {record.programme || "Programme not recorded"} ·{" "}
                  {record.className || "Class not recorded"} ·{" "}
                  {record.sessionTitle} · {record.status}
                </p>
                {record.status === "pending" && canVerifyAttendance && (
                  <div className="mt-2 flex gap-2">
                    <Button
                      onClick={() =>
                        void verifySeminarAttendance(record.id, "confirmed")
                      }
                    >
                      Confirm
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        void verifySeminarAttendance(record.id, "rejected")
                      }
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {attendance.length === 0 && (
              <p className="text-sm text-slate-500">
                No registrations recorded yet.
              </p>
            )}
          </div>
        </Card>
      </div>
    </TutorLayout>
  );
}
