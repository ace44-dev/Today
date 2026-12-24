import { adminApi } from "./adminApi";

export type GroupResultStatus = "pending" | "result" | "absent_pending" | "absent" | "fined";

export interface GroupResultStudent {
  id: number;
  groupId: number;
  studentId: string;
  studentName: string;
  status: GroupResultStatus;
  passed: boolean | null;
  absentReason: string | null;
  rejectNote: string | null;
  fineAmount: number;
  finedAt: string | null;
  confirmedByName: string | null;
  result: {
    id: string; typeId: string; score: string; certificateNo: string; examDate: string;
    file: { name: string; url: string };
  } | null;
}

export interface EndedGroup {
  id: number;
  name: string;
  subject: string;
  endedAt: string;
  deadline: string;
  daysLeft: number;
  teacherId: number | null;
  teacherName: string | null;
  filialName: string | null;
  endedByName: string | null;
  minType: string | null;
  minLevel: string | null;
  finePerStudent: number;
  students: GroupResultStudent[];
  summary: { total: number; passed: number; below: number; pending: number; absentPending: number; absent: number; fined: number };
}

export interface ResultRule {
  subject: string;
  deadlineDays: number;
  minType: string | null;
  minLevel: string | null;
  finePerStudent: number;
  updatedAt: string | null;
}

export const getEndedGroups = () => adminApi<{ today: string; groups: EndedGroup[] }>("/group-results");
export const getResultRules = () => adminApi<ResultRule[]>("/group-results/rules");
export const saveResultRule = (subject: string, body: { deadlineDays: number; minType: string | null; minLevel: string | null; finePerStudent: number }) =>
  adminApi<ResultRule>(`/group-results/rules/${encodeURIComponent(subject)}`, { method: "PUT", body: JSON.stringify(body) });
export const endGroup = (groupId: number) =>
  adminApi<{ ok: true; deadline: string; students: number }>(`/group-results/groups/${groupId}/end`, { method: "POST" });
export const markAbsent = (id: number, reason: string) =>
  adminApi<{ ok: true }>(`/group-results/${id}/absent`, { method: "POST", body: JSON.stringify({ reason }) });
export const confirmAbsent = (id: number, approve: boolean, note?: string) =>
  adminApi<{ ok: true }>(`/group-results/${id}/confirm`, { method: "POST", body: JSON.stringify({ approve, note }) });

export const RESULT_TYPE_LABEL: Record<string, string> = {
  cefr: "CEFR", ielts: "IELTS", toefl: "TOEFL", milliy: "Milliy sertifikat", olimpiada: "Olimpiada", boshqa: "Boşqa",
};

/** O'quvchi holati: matn va rang (Badge uchun). */
export function studentState(student: GroupResultStudent): { text: string; tone: "green" | "amber" | "red" | "gray" | "blue" } {
  switch (student.status) {
    case "result": return student.passed ? { text: "Natija bor", tone: "green" } : { text: "Natija minimaldan past", tone: "amber" };
    case "absent_pending": return { text: "«Topşirmadi»: menejer tasdig‘ini kutmoqda", tone: "blue" };
    case "absent": return { text: "Topşirmagan (tasdiqlangan, jarima yöq)", tone: "gray" };
    case "fined": return { text: student.fineAmount > 0 ? "Jarima yozildi" : "Muddat tugadi", tone: "red" };
    default: return { text: "Natija kutilmoqda", tone: "amber" };
  }
}

export const TONE_CLASS: Record<string, string> = {
  green: "bg-green-50 text-green-700", amber: "bg-amber-50 text-amber-700", red: "bg-red-50 text-red-700",
  gray: "bg-gray-100 text-gray-600", blue: "bg-blue-50 text-blue-700",
};

export const minLabel = (group: { minType: string | null; minLevel: string | null }) =>
  group.minType ? `${RESULT_TYPE_LABEL[group.minType] ?? group.minType}${group.minLevel ? ` ${group.minLevel} va yuqori` : ""}` : "istalgan sertifikat";
