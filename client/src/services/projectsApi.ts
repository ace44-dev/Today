import { adminApi } from "./adminApi";

export type Project = {
  id: number; name: string; kind: "2+6" | "uzedu" | "voucher" | "other"; selfMonths: number; stateMonths: number;
  stateMonthlyDefault: number; deductionPct: number; teacherPct: number; minAttendancePct: number; isActive: boolean;
};
export type ProjectInput = Omit<Project, "id">;
export type Phase = "self" | "state" | "finished" | "left";
export type ProjectStudent = {
  id: number; projectId: number; projectName: string; filialId: number; fullName: string; phone: string | null; birthDate: string | null;
  subject: string | null; teacherUserId: number | null; teacherName: string | null; startDate: string; coursePrice: number; stateMonthly: number;
  status: "active" | "finished" | "left"; leftAt: string | null; leftNote: string | null; note: string | null;
  phase: Phase; periodNo: number | null; periodsTotal: number; attendancePct: number | null; minAttendancePct: number;
  owedByStudent: number; owedByState: number; received: number;
  /** Markazdagi o'quvchidan o'tkazilgan bo'lsa: uning kartasi va guruhi. */
  studentId: string | null; groupName: string | null;
};
/** Loyihaga o'tkazish mumkin bo'lgan markazdagi o'quvchi (guruhi bilan). */
export type ProjectCandidate = {
  studentId: string; groupId: number; fullName: string; phone: string | null; birthDate: string | null;
  groupName: string; subject: string | null; teacherUserId: number | null; fee: number; joinedAt: string;
};
export const getProjectCandidates = (q: string) => adminApi<ProjectCandidate[]>(`/projects/candidates?q=${encodeURIComponent(q)}`);
export type PeriodRow = {
  no: number; kind: "self" | "state"; from: string; to: string; due: number; received: number; net: number;
  expectedState: number; expectedDiff: number; receivedState: number; receivedDiff: number;
  attendancePct: number | null; ended: boolean; teacher: number; teacherMonth: string | null; settled: boolean;
};
export type ProjectPayment = {
  id: number; kind: "self" | "diff" | "state"; periodNo: number | null; method: "bank" | "cash"; amount: number; net: number; deductionPct: number;
  paidOn: string; note: string | null; createdByName: string | null; voidedAt: string | null; voidReason: string | null;
};
export type StudentDetail = {
  student: ProjectStudent; project: Project; periods: PeriodRow[]; payments: ProjectPayment[];
  attendance: { day: string; present: boolean }[];
  totals: { owedByStudent: number; owedByState: number; received: number; teacher: number };
};
export type StudentInput = {
  projectId: number; fullName: string; phone?: string; birthDate?: string; subject?: string; teacherUserId?: number | null;
  startDate: string; coursePrice: number; stateMonthly: number; note?: string;
  studentId?: string; groupId?: number;
};
export type AttendanceRow = { id: number; fullName: string; subject: string | null; teacherName: string | null; projectName: string; present: boolean | null; source?: "journal" | "manual" | null };
export type SverkaRow = {
  studentId: number; fullName: string; projectName: string; teacherName: string | null; no: number; kind: "self" | "state"; from: string; to: string;
  attendancePct: number | null; minAttendancePct: number; expectedState: number; receivedState: number; expectedDiff: number; receivedDiff: number;
  due: number; received: number; gap: number;
};
export type Sverka = { month: string; rows: SverkaRow[]; totals: Record<"expectedState" | "receivedState" | "expectedDiff" | "receivedDiff" | "due" | "received" | "gap", number> };
type Pack = { gross: number; net: number; deductions: number; fromStudents: number; fromState: number };
export type Summary = {
  month: string; active: number; owedByStudents: number; owedByState: number;
  monthly: Pack & { teacher: number }; total: Pack & { teacher: number; center: number };
};
export type TeacherEarning = {
  teacherUserId: number; teacherName: string; earned: number; paid: number; left: number;
  items: { studentId: number; fullName: string; projectName: string; no: number; kind: "self" | "state"; net: number; attendancePct: number | null; teacherPct: number; amount: number }[];
  /** Davr tugagan, pul hali tushmagan: tushgach o'qituvchiga shuncha yoziladi. */
  later: number;
  laterItems: { studentId: number; fullName: string; projectName: string; no: number; kind: "self" | "state"; missing: number; amount: number; waitingFor: string; estimated: boolean; attendancePct: number | null }[];
};
export type MyProjectEarnings = { month: string; earned: number; paid: number; students: number; items: { fullName: string; projectName: string; no: number; kind: "self" | "state"; attendancePct: number | null; amount: number }[] };

const json = (body: unknown) => ({ body: JSON.stringify(body) });

export const getProjects = () => adminApi<Project[]>("/projects");
export const createProject = (input: ProjectInput) => adminApi<Project>("/projects", { method: "POST", ...json(input) });
export const updateProject = (id: number, input: ProjectInput) => adminApi<Project>(`/projects/${id}`, { method: "PATCH", ...json(input) });
export const getProjectTeachers = () => adminApi<{ id: number; fullName: string }[]>("/projects/teachers");
export const getProjectStudents = (query: { projectId?: number; status?: string; q?: string } = {}) => {
  const params = new URLSearchParams();
  if (query.projectId) params.set("projectId", String(query.projectId));
  if (query.status) params.set("status", query.status);
  if (query.q) params.set("q", query.q);
  return adminApi<ProjectStudent[]>(`/projects/students?${params}`);
};
export const getProjectStudent = (id: number) => adminApi<StudentDetail>(`/projects/students/${id}`);
export const createProjectStudent = (input: StudentInput) => adminApi<{ id: number }>("/projects/students", { method: "POST", ...json(input) });
export const updateProjectStudent = (id: number, input: Partial<StudentInput>) => adminApi<StudentDetail>(`/projects/students/${id}`, { method: "PATCH", ...json(input) });
export const leaveProjectStudent = (id: number, date: string, note: string, continueRegular = false) =>
  adminApi<StudentDetail>(`/projects/students/${id}/leave`, { method: "POST", ...json({ date, note, continueRegular }) });
export const restoreProjectStudent = (id: number) => adminApi<StudentDetail>(`/projects/students/${id}/restore`, { method: "POST" });
export const getProjectAttendance = (day: string, projectId?: number) => adminApi<AttendanceRow[]>(`/projects/attendance?day=${day}${projectId ? `&projectId=${projectId}` : ""}`);
export const saveProjectAttendance = (day: string, marks: { studentId: number; present: boolean }[]) =>
  adminApi<{ saved: number }>("/projects/attendance", { method: "PUT", ...json({ day, marks }) });
export const addProjectPayment = (input: { studentId: number; kind: "self" | "diff" | "state"; periodNo?: number | null; method: "bank" | "cash"; amount: number; paidOn: string; note?: string }) =>
  adminApi<{ id: number }>("/projects/payments", { method: "POST", ...json(input) });
export const voidProjectPayment = (id: number, reason: string) => adminApi<{ ok: true }>(`/projects/payments/${id}/void`, { method: "POST", ...json({ reason }) });
export const getProjectSverka = (month: string, projectId?: number) => adminApi<Sverka>(`/projects/sverka?month=${month}${projectId ? `&projectId=${projectId}` : ""}`);
export const getProjectSummary = (month: string) => adminApi<Summary>(`/projects/summary?month=${month}`);
export const getProjectTeacherEarnings = (month: string) => adminApi<TeacherEarning[]>(`/projects/teacher-earnings?month=${month}`);
export const payProjectTeacher = (teacherUserId: number, period: string, amount: number) =>
  adminApi<{ ok: true }>("/projects/teacher-payouts", { method: "POST", ...json({ teacherUserId, period, amount }) });
export const getMyProjectEarnings = (month: string) => adminApi<MyProjectEarnings>(`/projects/me/earnings?month=${month}`);

export const PHASE_LABEL: Record<Phase, string> = { self: "Özi tölaydi", state: "Davlat tölaydi", finished: "Tugagan", left: "Ketgan" };
export const PAY_KIND_LABEL = { self: "Öquvçi (birinçi oylar)", diff: "Öquvçi (oylik farq)", state: "Davlat" } as const;
export const thisMonth = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);
export const tashkentToday = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
