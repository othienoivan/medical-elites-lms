import { useEffect, useState } from "react";
import { getStudentLearningOverview, type StudentLearningOverview } from "../firebase/studentLearningOverview";
import useAccessScope from "./useAccessScope";
const empty: StudentLearningOverview = { overallProgress: 0, totalModules: 0, completedModules: 0, startedModules: 0, activity: [] };
export default function useStudentLearningOverview() {
  const scope = useAccessScope();
  const key = scope?.role === "student" ? JSON.stringify([scope.uid, scope.tenantId, scope.institutionId]) : "";
  const [result, setResult] = useState<{ key: string; overview: StudentLearningOverview; error: boolean }>();
  useEffect(() => {
    if (!key) return;
    let active = true;
    void getStudentLearningOverview().then(overview => { if (active) setResult({ key, overview, error: false }); })
      .catch(error => { console.warn("Student learning overview could not be loaded:", error); if (active) setResult({ key, overview: empty, error: true }); });
    return () => { active = false; };
  }, [key]);
  const current = key && result?.key === key ? result : undefined;
  return { ...(current?.overview ?? empty), loading: Boolean(key && !current), error: current?.error ?? false };
}
