import { useEffect, useState } from "react";
import { auth } from "../config/firebase";
import { recordStudyTime } from "../firebase/learningAnalytics";

import { isActiveStudySample, STUDY_IDLE_MS as IDLE_MS, STUDY_SAMPLE_MS as SAMPLE_MS } from "./studyActivityPolicy";
const FLUSH_MS = 45_000;

/** Visible, recently interactive lesson time; never backfill a suspended tab. */
export default function useLessonStudyTime(lessonId: string | undefined, uid: string | undefined) {
  const [error, setError] = useState(false);
  useEffect(() => {
    setError(false);
    if (!lessonId || !uid) return;
    let disposed = false;
    let lastInteraction = performance.now();
    let lastSample = performance.now();
    let start: number | null = null;
    let end = 0;
    const lesson = lessonId;
    const reset = () => { start = null; end = 0; };
    function flush() {
      if (start === null || end <= start) { reset(); return; }
      const data = { lessonId: lesson, startMs: start, endMs: end };
      reset();
      if (auth.currentUser?.uid !== uid) return;
      // A retry keeps the exact interval and server deduplication prevents double counting.
      void recordStudyTime(data).catch(async (error) => {
        if (auth.currentUser?.uid === uid && Date.now() - data.endMs < 90_000 && ["functions/unavailable", "functions/deadline-exceeded", "functions/internal"].includes(error?.code)) await recordStudyTime(data);
        else throw error;
      }).then(() => { if (!disposed) setError(false); }).catch(() => { if (!disposed) setError(true); });
    }
    function sample() {
      const now = performance.now();
      const elapsed = now - lastSample;
      lastSample = now;
      const playing = Array.from(document.querySelectorAll("video,audio")).some(media => {
        const item = media as HTMLMediaElement;
        return !item.paused && !item.ended && item.readyState >= 2;
      });
      if (!isActiveStudySample(document.visibilityState === "visible", playing, now - lastInteraction, elapsed)) {
        flush();
        return;
      }
      const wall = Date.now();
      const from = wall - Math.round(elapsed);
      if (start !== null && Math.abs(from - end) > 1000) flush();
      if (start === null) start = from;
      end = wall;
      if (end - start >= FLUSH_MS) flush();
    }
    function activity() {
      const now = performance.now();
      if (now - lastInteraction > IDLE_MS) { flush(); lastSample = now; }
      lastInteraction = now;
    }
    function visibility() {
      flush();
      lastSample = performance.now();
      if (document.visibilityState === "visible") lastInteraction = lastSample;
    }
    const events = ["pointerdown", "keydown", "scroll", "pointermove", "touchstart"] as const;
    events.forEach(event => window.addEventListener(event, activity, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", flush);
    const timer = window.setInterval(sample, SAMPLE_MS);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      events.forEach(event => window.removeEventListener(event, activity, true));
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", flush);
      sample();
      flush();
    };
  }, [lessonId, uid]);
  return error;
}
