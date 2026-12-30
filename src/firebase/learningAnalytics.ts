import { httpsCallable } from "firebase/functions";
import { functions } from "../config/firebase";

export type CourseProgress = { courseUnitId: string; totalLessons?: number; completedLessons?: number; unavailable?: boolean };
export type LearningStudent = {
  uid: string; name: string; activeMs: number; totalLessons: number; completedLessons: number;
  modules: { id: string; title: string; activeMs: number; lessons: { id: string; title: string; activeMs: number; completed: boolean }[] }[];
};
export const recordStudyTime = (data: { lessonId: string; startMs: number; endMs: number }) =>
  httpsCallable<typeof data, { creditedMs: number }>(functions, "recordLessonStudyTime")(data);
export const getCourseProgress = async (courseUnitIds: string[]) => (await httpsCallable<{courseUnitIds: string[]}, {courses: CourseProgress[]}>(functions, "getStudentCourseProgress")({courseUnitIds})).data.courses;
export const getTutorLearningAnalytics = async (courseUnitId: string) => (await httpsCallable<{courseUnitId: string}, {students: LearningStudent[]}>(functions, "getTutorLearningAnalytics")({courseUnitId})).data.students;
export function formatStudyTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
