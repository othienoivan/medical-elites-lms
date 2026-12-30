import { useEffect, useState } from "react";
import { getCourseProgress, type CourseProgress } from "../firebase/learningAnalytics";
import useAccessScope from "./useAccessScope";

/** Fetch only visible, assigned course ids using the existing callable authorization. */
export default function useCourseProgress(ids: string[], ready: boolean) {
  const scope = useAccessScope();
  const idsKey = JSON.stringify([...new Set(ids)].sort());
  const scopeKey = scope?.role === "student" ? JSON.stringify([scope.uid, scope.tenantId, scope.institutionId]) : "";
  const key = JSON.stringify([scopeKey, idsKey]);
  const [result, setResult] = useState<{ key: string; progress: Record<string, CourseProgress> }>();
  useEffect(() => {
    if (!ready || !scopeKey) return;
    let active = true;
    const requested: string[] = JSON.parse(idsKey);
    const chunks = Array.from({ length: Math.ceil(requested.length / 20) }, (_, i) => requested.slice(i * 20, i * 20 + 20));
    void Promise.allSettled(chunks.map(async chunk => {
      const data = await getCourseProgress(chunk);
      return data.filter(row => chunk.includes(row.courseUnitId));
    })).then(results => {
      if (!active) return;
      setResult({ key, progress: Object.fromEntries(results.flatMap(item => item.status === "fulfilled" ? item.value.map(row => [row.courseUnitId, row]) : [])) });
    });
    return () => { active = false; };
  }, [ready, scopeKey, idsKey, key]);
  return {
    progress: ready && scopeKey && result?.key === key ? result.progress : {},
    loading: Boolean(ready && scopeKey && ids.length && result?.key !== key),
  };
}
