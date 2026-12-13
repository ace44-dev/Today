import { adminApi } from "../services/adminApi";

export type MakeupStatus = "open" | "assigned" | "done" | "cancelled";

export interface Makeup {
  id: number;
  status: MakeupStatus;
  scheduledDate: string | null;
  topic: string;
  note: string;
  completedAt: string | null;
  supportTeacherId: number | null;
  supportTeacherName: string | null;
  lessonId: number;
  lessonDate: string;
  lessonTopic: string;
  studentId: number;
  studentName: string;
  groupId: number;
  groupName: string;
  teacherId: number;
  teacherName: string;
  absenceNote: string | null;
}

export interface MakeupSettings { teacherRate: number; supportRate: number; makeupFrom: string }

export interface LessonPay {
  period: string;
  settings: MakeupSettings;
  teachers: { userId: number; fullName: string; paid: number; unpaid: number; amount: number }[];
  supports: { userId: number; fullName: string; done: number; amount: number }[];
}

const post = <T>(path: string, body: unknown = {}) => adminApi<T>(path, { method: "POST", body: JSON.stringify(body) });

export const getMakeups = (status = "") => adminApi<Makeup[]>(`/makeups${status ? `?status=${status}` : ""}`);
export const getSupportTeachers = () => adminApi<{ id: number; fullName: string }[]>("/makeups/support-teachers");
export const getLessonPay = (period: string) => adminApi<LessonPay>(`/makeups/pay?period=${encodeURIComponent(period)}`);
export const getMakeupSettings = () => adminApi<MakeupSettings>("/makeups/settings");
export const saveMakeupSettings = (body: MakeupSettings) => adminApi<MakeupSettings>("/makeups/settings", { method: "PUT", body: JSON.stringify(body) });
export const takeMakeup = (id: number, scheduledDate?: string) => post<Makeup>(`/makeups/${id}/take`, scheduledDate ? { scheduledDate } : {});
export const assignMakeup = (id: number, supportTeacherId: number, scheduledDate?: string) => post<Makeup>(`/makeups/${id}/assign`, { supportTeacherId, ...(scheduledDate ? { scheduledDate } : {}) });
export const releaseMakeup = (id: number) => post<Makeup>(`/makeups/${id}/release`);
export const completeMakeup = (id: number, topic: string, note: string) => post<Makeup>(`/makeups/${id}/complete`, { topic, note });
export const cancelMakeup = (id: number) => post<Makeup>(`/makeups/${id}/cancel`);
