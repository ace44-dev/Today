import { adminApi } from "../services/adminApi";

export type MakeupStatus = "open" | "assigned" | "done" | "cancelled";

export interface Makeup {
  id: number;
  status: MakeupStatus;
  /** absence: o'quvchi kelmadi; retake: mavzu testida past natija, mavzu qayta o'tiladi. */
  kind: "absence" | "retake";
  /** Kimda: support navbatida yoki guruh o'qituvchisida. */
  assignee: "support" | "teacher";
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
  scheduledHour: number | null;
  roomId: number | null;
  roomName: string | null;
  online: boolean;
  meetLink: string | null;
  /** O'quvchi javobi: pending — kutilmoqda, yes — "Boraman", no — "Bora olmayman". */
  confirmStatus: "pending" | "yes" | "no" | null;
  attended: boolean | null;
  penaltyCoins: number;
}

/** Support darsi qachon va qayerda. */
export interface MakeupSchedule { scheduledDate?: string; scheduledHour?: number; roomId?: number; online?: boolean; meetLink?: string }

export interface CabinBoard {
  date: string; today: string; nowHour: number;
  rooms: Array<{ id: number; name: string; capacity: number; filialName: string | null }>;
  slots: Array<{ roomId: number; hour: number; booked: number; supportNames: string | null }>;
}

export interface MakeupSettings { teacherRate: number; makeupFrom: string; noShowCoins?: number }

export interface LessonPay {
  period: string;
  settings: MakeupSettings;
  teachers: { userId: number; fullName: string; paid: number; unpaid: number; amount: number }[];
}

const post = <T>(path: string, body: unknown = {}) => adminApi<T>(path, { method: "POST", body: JSON.stringify(body) });

export const getMakeups = (status = "") => adminApi<Makeup[]>(`/makeups${status ? `?status=${status}` : ""}`);
export const getSupportTeachers = () => adminApi<{ id: number; fullName: string }[]>("/makeups/support-teachers");
export const getLessonPay = (period: string) => adminApi<LessonPay>(`/makeups/pay?period=${encodeURIComponent(period)}`);
export const getMakeupSettings = () => adminApi<MakeupSettings>("/makeups/settings");
export const saveMakeupSettings = (body: MakeupSettings) => adminApi<MakeupSettings>("/makeups/settings", { method: "PUT", body: JSON.stringify(body) });
export const takeMakeup = (id: number, schedule: MakeupSchedule = {}) => post<Makeup>(`/makeups/${id}/take`, schedule);
export const assignMakeup = (id: number, supportTeacherId: number, schedule: MakeupSchedule = {}) => post<Makeup>(`/makeups/${id}/assign`, { supportTeacherId, ...schedule });
export const scheduleMakeup = (id: number, schedule: MakeupSchedule) => post<Makeup>(`/makeups/${id}/schedule`, schedule);
export const noShowMakeup = (id: number) => post<Makeup>(`/makeups/${id}/no-show`);
export const getCabins = (date: string) => adminApi<CabinBoard>(`/makeups/cabins?date=${encodeURIComponent(date)}`);
export const releaseMakeup = (id: number) => post<Makeup>(`/makeups/${id}/release`);
export const completeMakeup = (id: number, topic: string, note: string) => post<Makeup>(`/makeups/${id}/complete`, { topic, note });
export const getMyRetakes = () => adminApi<Makeup[]>("/makeups/retakes/mine");
export const retakeDone = (id: number, note = "", online = false, meetLink = "") =>
  post<Makeup>(`/makeups/${id}/retake-done`, { note, online, ...(online && meetLink.trim() ? { meetLink: meetLink.trim() } : {}) });
export const retakeToSupport = (id: number) => post<Makeup>(`/makeups/${id}/to-support`);
export const cancelMakeup = (id: number) => post<Makeup>(`/makeups/${id}/cancel`);
