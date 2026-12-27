import { adminApi, buildQuery, type Paged, type QueryValue } from "./adminApi";

export interface AttendanceRow {
  id: number;
  fullName: string;
  grade: string;
  groupId: number;
  groupName: string;
  lessons: number;
  present: number;
  late: number;
  absent: number;
  rate: number | null;
}

export interface AttendanceSummary {
  students: number;
  lessons: number;
  attended: number;
  absent: number;
  rate: number | null;
}

export interface AbsenceContact {
  label: string;
  phone: string;
}

export interface AbsentStudent {
  id: number;
  fullName: string;
  groupName: string;
  roomName: string | null;
  start: string | null;
  /** Anketadagi hamma raqam: avval o'zi, keyin ota va ona. */
  contacts: AbsenceContact[];
  note: string;
  notified: boolean;
  canNotify: boolean;
  /** "Bog'lanish kerak": menejer izohi va uni yozish muddati (KPI faqat muddat ichida). */
  entryId: number;
  contactNote: string | null;
  contactAt: string | null;
  contactByName: string | null;
  contactDeadline: string | null;
}

export interface AbsenceStreak {
  id: number;
  intakeId: string | null;
  fullName: string;
  groupId: number;
  groupName: string;
  /** Ketma-ket nechta dars kelmagan. */
  streak: number;
  /** Ketma-ketlik boshlangan dars sanasi (YYYY-MM-DD). */
  since: string;
  /** Oxirgi kelgan dars sanasi, hech kelmagan bo'lsa null. */
  lastAttended: string | null;
  phones: string[];
}

export interface AbsenceNoticeReport {
  provider: string;
  delivers: boolean;
  summary: { sent: number; logged: number; failed: number; skipped: number };
  results: { studentId: number; fullName: string; status: string; reason: string }[];
}

export const getAttendanceGroups = () => adminApi<Array<{ id: number; name: string }>>("/attendance/groups");
export const getAttendancePage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<AttendanceRow> & { summary: AttendanceSummary }>(`/attendance${buildQuery(params)}`);
export const getAbsentStudents = (params: Record<string, QueryValue>) =>
  adminApi<AbsentStudent[]>(`/attendance/absent${buildQuery(params)}`);
export const getAbsenceStreaks = (params: Record<string, QueryValue>) =>
  adminApi<AbsenceStreak[]>(`/attendance/streaks${buildQuery(params)}`);
export const sendAbsenceNotices = (date: string, studentIds: number[]) =>
  adminApi<AbsenceNoticeReport>("/attendance/absence-notices", { method: "POST", body: JSON.stringify({ date, studentIds }) });

export interface DeskLesson {
  groupId: number;
  groupName: string;
  roomName: string | null;
  teacherName: string;
  start: string;
  end: string;
  studentCount: number;
  takenAt: string | null;
  takenByName: string | null;
  takenByRole: string | null;
  state: "taken" | "overdue" | "started" | "upcoming";
}
export type DeskMark = "present" | "late" | "absent";
export interface DeskSheet {
  lessonId: number;
  topic: string;
  students: { id: number; fullName: string; attendance: DeskMark; marked: boolean }[];
}
export interface AttendanceSettings { graceMinutes: number; warnMinutes: number; contactMinutes: number }

export const getDesk = (date: string) => adminApi<DeskLesson[]>(`/attendance/desk?date=${encodeURIComponent(date)}`);
export const getDeskSheet = (groupId: number, date: string) =>
  adminApi<DeskSheet>(`/attendance/desk/sheet?groupId=${groupId}&date=${encodeURIComponent(date)}`);
export const saveDeskSheet = (body: { groupId: number; date: string; entries: { studentId: number; attendance: DeskMark }[] }) =>
  adminApi<{ saved: true }>("/attendance/desk/sheet", { method: "PUT", body: JSON.stringify(body) });
export const getDeskSettings = () => adminApi<AttendanceSettings>("/attendance/desk/settings");
export const saveAbsenceContact = (entryId: number, note: string) =>
  adminApi<{ ok: true; onTime: boolean }>(`/attendance/absent/${entryId}/contact`, { method: "PUT", body: JSON.stringify({ note }) });
export const saveDeskSettings = (body: Partial<AttendanceSettings>) =>
  adminApi<AttendanceSettings>("/attendance/desk/settings", { method: "PUT", body: JSON.stringify(body) });
