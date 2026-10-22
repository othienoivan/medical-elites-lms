import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import TutorLayout from "../components/layout/TutorLayout";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import useAuth from "../hooks/useAuth";
import { uploadFileToStorage } from "../firebase/storage";
import {
  watchCommittee,
  watchSeminar,
  type CommitteeMember,
} from "../firebase/seminars";
import {
  addCompetitionEvent,
  updateCompetitionEventStatus,
  updateCompetitionEventRubric,
  addParticipant,
  addSeminarQuestion,
  addSeminarResource,
  addSeminarSession,
  aiMarkSeminarAnswerAttempt,
  markSeminarAnswerAttempt,
  saveJudgeScore,
  saveParticipantResponse,
  verifySeminarAttendance,
  watchSeminarAttendance,
  watchCompetitionEvents,
  watchJudgeScores,
  watchParticipants,
  watchParticipantResponses,
  watchSeminarQuestions,
  watchSeminarResponseSubmissions,
  watchSeminarResources,
  watchSeminarSessions,
  type CompetitionEvent,
  type JudgeScore,
  type Participant,
  type SeminarAttendance,
  type SeminarQuestion,
  type SeminarQuestionAttempt,
  type SeminarParticipantResponse,
  type AiSeminarMarkingDraft,
  type SeminarResource,
  type SeminarSession,
} from "../firebase/seminarCompetition";
const field = "w-full rounded-xl border px-3 py-3";
const defaultRubric = [
  { criterion: "Knowledge and accuracy", maximum: 20 },
  { criterion: "Case analysis", maximum: 25 },
  { criterion: "Communication / teach-back", maximum: 15 },
  { criterion: "Practical safety", maximum: 30 },
  { criterion: "Teamwork", maximum: 10 },
];
export default function SeminarCompetitionManagerPage() {
  const { seminarId = "" } = useParams();
  const { currentUser, userProfile } = useAuth();
  const [events, setEvents] = useState<CompetitionEvent[]>([]),
    [people, setPeople] = useState<Participant[]>([]),
    [scores, setScores] = useState<JudgeScore[]>([]),
    [resources, setResources] = useState<SeminarResource[]>([]),
    [sessions, setSessions] = useState<SeminarSession[]>([]),
    [attendance, setAttendance] = useState<SeminarAttendance[]>([]),
    [questions, setQuestions] = useState<SeminarQuestion[]>([]),
    [participantResponses, setParticipantResponses] = useState<SeminarParticipantResponse[]>([]);
  const [responseAttempts, setResponseAttempts] = useState<
      SeminarQuestionAttempt[]
    >([]),
    [markDrafts, setMarkDrafts] = useState<
      Record<string, { score: string; maximum: string; feedback: string }>
    >({}),
    [aiDrafts, setAiDrafts] = useState<Record<string, AiSeminarMarkingDraft>>({}),
    [aiBusyAttempt, setAiBusyAttempt] = useState("");
  const [committee, setCommittee] = useState<CommitteeMember[]>([]),
    [ownerUid, setOwnerUid] = useState("");
  const [eventTitle, setEventTitle] = useState(""),
    [person, setPerson] = useState({
      eventId: "",
      name: "",
      department: "Nursing",
      category: "Departmental",
    }),
    [selected, setSelected] = useState(""),
    [criteria, setCriteria] = useState(defaultRubric.map((item) => ({ ...item, score: 0, comment: "" }))),
    [rubricDrafts, setRubricDrafts] = useState<Record<string, string>>({}),
    [upload, setUpload] = useState({
      eventId: "",
      kind: "questions" as SeminarResource["kind"],
      title: "",
    }),
    [file, setFile] = useState<File | null>(null),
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
    }),
    [participantResponse, setParticipantResponse] = useState({ participantId: "", questionId: "", response: "" }),
    [message, setMessage] = useState("");
  useEffect(() => {
    const un = [
      watchCompetitionEvents(seminarId, setEvents),
      watchParticipants(seminarId, setPeople),
      watchJudgeScores(seminarId, setScores),
      watchSeminarResources(seminarId, setResources),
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
    committee.some(
      (member) =>
        member.uid === currentUser?.uid &&
        member.active &&
        member.role === "Attendance Officer",
    );
  const current = people.find((x) => x.id === selected);
  const currentEvent = events.find((event) => event.id === current?.eventId);
  useEffect(() => {
    const rubric = currentEvent?.rubric?.length ? currentEvent.rubric : defaultRubric;
    setCriteria(rubric.map((item) => ({ ...item, score: 0, comment: "" })));
  }, [currentEvent?.id, currentEvent?.rubric]);
  const total = criteria.reduce((s, x) => s + x.score, 0),
    maximum = criteria.reduce((s, x) => s + x.maximum, 0);
  const leaderboard = useMemo(
    () =>
      people
        .map((p) => {
          const js = scores.filter((s) => s.participantId === p.id);
          return {
            p,
            js,
            official:
              js.length === 2
                ? js.reduce((n, s) => n + (s.total / s.maximum) * 100, 0) / 2
                : null,
          };
        })
        .sort((a, b) => (b.official ?? -1) - (a.official ?? -1)),
    [people, scores],
  );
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
  async function uploadResource(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setMessage("Uploading...");
    const result = await uploadFileToStorage({ file, folder: "documents" });
    await addSeminarResource(seminarId, {
      ...upload,
      fileUrl: result.downloadUrl,
      fileName: result.fileName,
    });
    setMessage("Resource uploaded and published.");
    setFile(null);
  }
  return (
    <TutorLayout
      title="Seminar Competition Control"
      subtitle="Manage events, participants, resources, judge scoring and the public leaderboard."
    >
      <div className="mb-5 flex flex-wrap gap-3">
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
            setMessage("Audience participation link copied.");
          }}
        >
          Copy audience link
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
          <form
            className="mt-4 flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              await addCompetitionEvent(seminarId, {
                title: eventTitle,
                status: "draft",
                order: events.length + 1,
                rubric: defaultRubric,
                rubricMaximum: defaultRubric.reduce((sum, item) => sum + item.maximum, 0),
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
            <Button type="submit">Add event</Button>
          </form>
          <div className="mt-4 space-y-2">
            {events.map((item) => (
              <div className="rounded-xl bg-slate-50 p-3" key={item.id}>
                <div className="flex items-center justify-between gap-3"><div><b>{item.title}</b><p className="text-xs text-slate-500">Questions and the scoring rubric are available to the audience only while this event is live.</p></div>
                <select className="rounded-lg border p-2" value={item.status} onChange={(event) => void updateCompetitionEventStatus(item.id, event.target.value as CompetitionEvent["status"])}>
                  <option value="draft">Draft</option>
                  <option value="live">Live</option>
                  <option value="closed">Closed</option>
                </select></div>
                <textarea className={`${field} mt-3 min-h-28 bg-white`} value={rubricDrafts[item.id] ?? (item.rubric?.length ? item.rubric : defaultRubric).map((criterion) => `${criterion.criterion} | ${criterion.maximum}`).join("\n")} onChange={(event) => setRubricDrafts({ ...rubricDrafts, [item.id]: event.target.value })} aria-label={`${item.title} checklist rubric`} />
                <Button className="mt-2" variant="outline" onClick={async () => {
                  const lines = (rubricDrafts[item.id] ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
                  const rubric = lines.map((line) => { const [criterion, maximum] = line.split("|").map((value) => value.trim()); return { criterion, maximum: Number(maximum) }; });
                  if (!rubric.length || rubric.some((entry) => !entry.criterion || !Number.isFinite(entry.maximum) || entry.maximum <= 0)) { setMessage("Use one rubric criterion per line in the format: Criterion | Maximum mark."); return; }
                  await updateCompetitionEventRubric(item.id, rubric);
                  setMessage("Event checklist saved for judges and audience scorers.");
                }}>Save checklist / rubric</Button>
              </div>
            ))}
          </div>
          <form
            className="mt-5 grid gap-3 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              await addParticipant(seminarId, person);
              setPerson({ ...person, name: "" });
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
              {events.map((x) => (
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
            <input
              className={field}
              value={person.department}
              onChange={(e) =>
                setPerson({ ...person, department: e.target.value })
              }
              placeholder="Department"
            />
            <Button type="submit">Add participant</Button>
          </form>
          <div className="mt-5 space-y-2">
            {leaderboard.map((x, i) => (
              <button
                key={x.p.id}
                onClick={() => setSelected(x.p.id)}
                className="flex w-full justify-between rounded-xl border p-3 text-left"
              >
                <span>
                  <b>
                    {i + 1}. {x.p.name}
                  </b>
                  <small className="block text-slate-500">
                    {x.p.department}
                  </small>
                </span>
                <b>
                  {x.official == null
                    ? `${x.js.length}/2 judges`
                    : `${x.official.toFixed(1)}%`}
                </b>
              </button>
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
          <h2 className="text-xl font-black">
            Upload questions and scoring resources
          </h2>
          <form className="mt-4 space-y-3" onSubmit={uploadResource}>
            <select
              required
              className={field}
              value={upload.eventId}
              onChange={(e) =>
                setUpload({ ...upload, eventId: e.target.value })
              }
            >
              <option value="">Select event</option>
              {events.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </select>
            <select
              className={field}
              value={upload.kind}
              onChange={(e) =>
                setUpload({
                  ...upload,
                  kind: e.target.value as SeminarResource["kind"],
                })
              }
            >
              <option value="questions">Questions</option>
              <option value="marking-guide">Marking guide</option>
              <option value="checklist">Checklist / rubric</option>
            </select>
            <input
              required
              className={field}
              value={upload.title}
              onChange={(e) => setUpload({ ...upload, title: e.target.value })}
              placeholder="Resource title"
            />
            <input
              required
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <Button type="submit">Upload resource</Button>
          </form>
          <div className="mt-4 space-y-2">
            {resources.map((x) => (
              <a
                className="block rounded-xl border p-3 font-semibold text-blue-700"
                href={x.fileUrl}
                target="_blank"
                rel="noreferrer"
                key={x.id}
              >
                {x.title} · {x.kind}
              </a>
            ))}
          </div>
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
              await addSeminarQuestion(seminarId, {
                eventId: question.eventId,
                type: question.type,
                prompt: question.prompt,
                options,
                correctOption:
                  question.type === "mcq" ? question.correctOption : "",
                markingGuide: question.markingGuide,
                marks: question.marks,
              });
              setQuestion({
                ...question,
                prompt: "",
                optionsText: "",
                correctOption: "",
                markingGuide: "",
              });
              setMessage("Question and marking guide saved.");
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
              {events.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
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
            <p className="rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-900">
              This question is part of the participant question set. The audience will receive it automatically when this event is set to Live, and access will close when the event closes.
            </p>
            <Button type="submit">Save question</Button>
          </form>
          <p className="mt-4 text-sm font-semibold text-slate-600">
            {questions.length} browser-authored question
            {questions.length === 1 ? "" : "s"}
          </p>
        </Card>
        <Card>
          <h2 className="text-xl font-black">Publish participant answers</h2>
          <p className="mt-1 text-sm text-slate-600">Record the answer given by a participant or team. The audience can then inspect it beside the relevant question for transparency.</p>
          <form className="mt-4 space-y-3" onSubmit={async (event) => {
            event.preventDefault();
            const participant = people.find((item) => item.id === participantResponse.participantId);
            const selectedQuestion = questions.find((item) => item.id === participantResponse.questionId);
            if (!participant || !selectedQuestion) return;
            await saveParticipantResponse(seminarId, { eventId: participant.eventId, participantId: participant.id, participantName: participant.name, questionId: selectedQuestion.id, questionPrompt: selectedQuestion.prompt, response: participantResponse.response.trim() });
            setParticipantResponse({ ...participantResponse, questionId: "", response: "" });
            setMessage("Participant answer published to the audience.");
          }}>
            <select required className={field} value={participantResponse.participantId} onChange={(event) => setParticipantResponse({ participantId: event.target.value, questionId: "", response: "" })}>
              <option value="">Select participant or team</option>
              {people.map((item) => <option key={item.id} value={item.id}>{item.name} · {events.find((event) => event.id === item.eventId)?.title || "Event"}</option>)}
            </select>
            <select required className={field} value={participantResponse.questionId} onChange={(event) => setParticipantResponse({ ...participantResponse, questionId: event.target.value })}>
              <option value="">Select question answered</option>
              {questions.filter((item) => item.eventId === people.find((person) => person.id === participantResponse.participantId)?.eventId).map((item) => <option key={item.id} value={item.id}>{item.prompt.slice(0, 120)}</option>)}
            </select>
            <textarea required className={`${field} min-h-32`} value={participantResponse.response} onChange={(event) => setParticipantResponse({ ...participantResponse, response: event.target.value })} placeholder="Enter the participant's answer exactly as given" />
            <Button type="submit">Publish participant answer</Button>
          </form>
          <div className="mt-4 space-y-2">{participantResponses.map((item) => <div key={item.id} className="rounded-xl bg-slate-50 p-3"><p className="font-bold">{item.participantName}</p><p className="mt-1 text-sm text-slate-600">{item.questionPrompt}</p><p className="mt-2 whitespace-pre-wrap text-sm"><strong>Answer:</strong> {item.response}</p></div>)}</div>
        </Card>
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
                    <h3 className="font-black">{attempt.participantName}</h3>
                    <p className="text-sm text-slate-500">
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
                        <p className="font-black text-cyan-950">AI draft — committee review required</p>
                        <p className="mt-1 text-sm text-cyan-900">
                          {aiDrafts[attempt.id].usedMarkingGuides
                            ? "The saved marking guides were used as the authoritative standard."
                            : "One or more questions had no marking guide; the AI used a provisional medically accurate standard for those items."}
                        </p>
                        <div className="mt-3 space-y-2">
                          {aiDrafts[attempt.id].questionMarks.map((item, index) => (
                            <div key={item.questionId} className="rounded-lg bg-white p-3 text-sm">
                              <strong>{index + 1}. {item.marksAwarded}/{item.maximumMarks}</strong>
                              <p className="mt-1 line-clamp-2 text-slate-600">{item.prompt}</p>
                              <p className="mt-1">{item.feedback}</p>
                            </div>
                          ))}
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
                            setMessage("AI is reviewing the submission. Long answers may take several minutes...");
                            const aiDraft = await aiMarkSeminarAnswerAttempt(attempt.id);
                            setAiDrafts((current) => ({ ...current, [attempt.id]: aiDraft }));
                            setMarkDrafts((current) => ({
                              ...current,
                              [attempt.id]: {
                                score: String(aiDraft.score),
                                maximum: String(aiDraft.maximum),
                                feedback: aiDraft.feedback,
                              },
                            }));
                            setMessage("AI draft completed. Review and edit it before publishing the score.");
                          } catch (error) {
                            const detail = error instanceof Error ? error.message : "AI marking could not be completed.";
                            setMessage(
                              detail.includes("deadline-exceeded") || detail.toLowerCase().includes("deadline exceeded")
                                ? "AI marking exceeded nine minutes. No official score was published; review the work manually or try again."
                                : detail,
                            );
                          } finally {
                            setAiBusyAttempt("");
                          }
                        }}
                      >
                        {aiBusyAttempt === attempt.id ? "AI is marking..." : "AI-assisted marking"}
                      </Button>
                      <Button
                        disabled={!draft.score || !draft.maximum || aiBusyAttempt === attempt.id}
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
            Only the seminar owner or a committee member assigned as Attendance
            Officer can confirm these records.
          </p>
          <div className="mt-3 space-y-3">
            {attendance.map((record) => (
              <div key={record.id} className="rounded-xl border p-3">
                <b>{record.attendeeName}</b>
                <p className="text-sm text-slate-500">
                  {record.attendeeEmail} · {record.sessionTitle} ·{" "}
                  {record.status}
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
