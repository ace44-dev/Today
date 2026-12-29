import { adminApi } from "./adminApi";

export type Grade = "chala" | "orta" | "alo";
export interface RatedTeacher {
  teacherId: number; fullName: string; filialName: string | null; groups: number; students: number;
  firstAvg: number | null; attempts: number; rank: number; grade: Grade | null; counted: boolean;
}
export interface TeacherRating {
  period: string; kind: "month" | "year"; from: string; to: string; minAttempts: number;
  gradeLabels: Record<Grade, string>; best: RatedTeacher | null; teachers: RatedTeacher[];
}
export interface GroupRetake {
  groupId: number; groupName: string; teacherName: string | null; testId: number; level: number;
  topic: string | null; attempts: number; members: number; avg: number; lastAt: string;
}

export const getTeacherRating = (period: string) => adminApi<TeacherRating>(`/teacher-rating?period=${encodeURIComponent(period)}`);
export const getGroupRetakes = () => adminApi<{ threshold: number; items: GroupRetake[] }>("/teacher-rating/group-retakes");
