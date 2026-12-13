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

export interface AbsentStudent {
  id: number;
  fullName: string;
  groupName: string;
  note: string;
  notified: boolean;
  canNotify: boolean;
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
export const sendAbsenceNotices = (date: string, studentIds: number[]) =>
  adminApi<AbsenceNoticeReport>("/attendance/absence-notices", { method: "POST", body: JSON.stringify({ date, studentIds }) });

export interface DeskLesson {
  groupId: number;
  groupName: string;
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
export interface AttendanceSettings { graceMinutes: number; teacherKpi: number; managerKpi: number }

export const getDesk = (date: string) => adminApi<DeskLesson[]>(`/attendance/desk?date=${encodeURIComponent(date)}`);
export const getDeskSheet = (groupId: number, date: string) =>
  adminApi<DeskSheet>(`/attendance/desk/sheet?groupId=${groupId}&date=${encodeURIComponent(date)}`);
export const saveDeskSheet = (body: { groupId: number; date: string; entries: { studentId: number; attendance: DeskMark }[] }) =>
  adminApi<{ saved: true }>("/attendance/desk/sheet", { method: "PUT", body: JSON.stringify(body) });
export const getDeskSettings = () => adminApi<AttendanceSettings>("/attendance/desk/settings");
export const saveDeskSettings = (body: AttendanceSettings) =>
  adminApi<AttendanceSettings>("/attendance/desk/settings", { method: "PUT", body: JSON.stringify(body) });
