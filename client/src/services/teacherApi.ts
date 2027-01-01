import { getAdminToken, logoutAdmin, redirectToLogin } from './auth';
const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

export type TeacherScheduleSlot = { day_of_week: number; start_time: string; end_time: string };
export type TeacherGroup = {
  id: number;
  name: string;
  schedule: TeacherScheduleSlot[];
  studentCount: number;
  averageGrade: number | null;
  nextLessonDate: string | null;
  /** Fan nomi va xona (admin guruhiga bog'langan bo'lsa). */
  subject?: string | null;
  roomName?: string | null;
};
export type TeacherDashboardLesson = {
  id: number;
  groupId: number;
  groupName: string;
  lessonDate: string;
  topic: string;
  schedule: TeacherScheduleSlot[];
};
export type TeacherDashboardData = {
  teacher: { id: number; fullName: string; email: string };
  groups: TeacherGroup[];
  upcomingLessons: TeacherDashboardLesson[];
};
export type JournalRosterEntry = {
  studentId: number;
  fullName: string;
  grade: string;
  lessonGrade: number | null;
  homeworkGrade: number | null;
  conductGrade: number | null;
  attendance: 'present' | 'absent' | 'late';
  note: string;
  /** O'quvchi topshirgan uy vazifasi (matn va/yoki fayl). */
  submissionAnswer?: string | null;
  submissionFileUrl?: string | null;
  /** Telefon qutisi (faqat bugungi dars). null — bugun emas. */
  phone?: PhoneMark | null;
};
/** handed — QR orqali topshirdi; check — sababini so'rash kerak; skip — so'ralmaydi. */
export type PhoneState = 'handed' | 'no_phone' | 'not_brought' | 'sent' | 'check' | 'skip';
export type PhoneReason = 'no_phone' | 'not_brought' | 'sent';
export type PhoneMark = { state: PhoneState; handedAt: string | null };
/** Davomatni o'qituvchi dars boshlanganidan keyin `graceMinutes` ichida olishi kerak, keyin uni menejer oladi. */
export type AttendanceWindow = {
  state: 'open' | 'locked' | 'taken' | 'taken_by_staff';
  startsAt: string | null;
  deadlineAt: string | null;
  graceMinutes: number;
};
export type LessonJournalData = {
  lesson: { id: number; topic: string; homework: string; materialUrl: string | null; materialName: string; attendance: AttendanceWindow } | null;
  students: JournalRosterEntry[];
};
export type JournalLessonSummary = {
  id: number;
  lessonDate: string;
  topic: string;
  unitId?: number | null;
  homework: string;
  attendance: AttendanceWindow;
  entries: Array<{
    studentId: number;
    fullName: string;
    lessonGrade: number | null;
    homeworkGrade: number | null;
    conductGrade: number | null;
    attendance: 'present' | 'absent' | 'late';
    note: string;
  }>;
};
export type JournalSaveInput = {
  lesson_date: string;
  homework: string;
  /** Dars materiali; bo'sh qator — olib tashlash, yuborilmasa o'zgarmaydi. */
  materialUrl?: string;
  materialName?: string;
  entries: Array<{
    student_id: number;
    lesson_grade: number | null;
    homework_grade: number | null;
    conduct_grade: number | null;
    attendance: 'present' | 'absent' | 'late';
    note: string;
  }>;
};

async function teacherRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAdminToken();
  if (!token) {
    redirectToLogin();
    throw new Error('Öqituvçi hisobi bilan kiring.');
  }
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...init.headers, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401 || response.status === 403) {
    logoutAdmin();
    redirectToLogin();
    throw new Error('Öqituvçi sessiyasi tugagan. Qayta kiring.');
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    throw new Error(message || 'Sörovni bajarib bölmadi.');
  }
  return payload as T;
}

export const getTeacherDashboard = (): Promise<TeacherDashboardData> => teacherRequest<TeacherDashboardData>('/school/teacher/dashboard');
export const getTeacherGroup = (id: number): Promise<TeacherGroupData> => teacherRequest<TeacherGroupData>(`/school/teacher/groups/${id}`);
type TeacherGroupData = {
  group: Omit<TeacherGroup, 'studentCount' | 'averageGrade' | 'nextLessonDate'>;
  students: Array<{ id: number; fullName: string; grade: string; admissionLevel: string; averageGrade: number | null; attendedLessons: number; journalCount: number }>;
  lessonPlans: Array<{ id: number; lessonDate: string; topic: string; homework: string }>;
  metrics: { averageGrade: number | null; absentCount: number; issueCount: number };
};
export const getTeacherJournal = (groupId: number, date: string): Promise<LessonJournalData> => 
  teacherRequest<LessonJournalData>(`/school/teacher/groups/${groupId}/journal?date=${encodeURIComponent(date)}`);
export const getTeacherJournalRange = (groupId: number, from: string, to: string): Promise<{ lessons: JournalLessonSummary[] }> => 
  teacherRequest<{ lessons: JournalLessonSummary[] }>(`/school/teacher/groups/${groupId}/journal/range?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
export const setTeacherPhoneReason = (groupId: number, studentId: number, reason: PhoneReason | null): Promise<PhoneMark> =>
  teacherRequest<PhoneMark>(`/school/teacher/groups/${groupId}/phone`, { method: 'PUT', body: JSON.stringify({ studentId, reason }) });
export const saveTeacherJournal = (groupId: number, input: JournalSaveInput): Promise<{ saved: boolean }> => 
  teacherRequest<{ saved: boolean }>(`/school/teacher/groups/${groupId}/journal`, {
    method: 'PUT', body: JSON.stringify(input),
  });
export const getTeacherStudent = (id: number): Promise<TeacherStudentData> => teacherRequest<TeacherStudentData>(`/school/teacher/students/${id}`);
export type TeacherStudentData = {
  student: { id: number; fullName: string; grade: string; admissionLevel: string; admissionTestResults: Array<{ subject: string; score: number; total: number; reached_level: number; completed_at: string }>; groupId: number; groupName: string };
  history: Array<{
    lessonDate: string;
    topic: string;
    lessonGrade: number | null;
    homeworkGrade: number | null;
    conductGrade: number | null;
    attendance: 'present' | 'absent' | 'late';
    note: string;
  }>;
};

/** Uyga vazifa PDF idan AI vazifa matnini tayyorlaydi (hech narsa saqlanmaydi). */
export function analyzeHomeworkPdf(file: File, topic?: string): Promise<{ homework: string; pages: number; truncated: boolean }> {
  const body = new FormData();
  body.append('file', file);
  if (topic) body.append('topic', topic);
  return teacherRequest('/school/teacher/homework/analyze', { method: 'POST', body });
}

/* ---------- Dars: "Boşladim" / "Tugatdim" va hisobot ---------- */
export type LessonState = 'upcoming' | 'ready' | 'running' | 'can_end' | 'ended' | 'missed' | 'not_ended' | 'no_record';
export type TeacherLessonRecord = {
  id: number; groupId: number; startTime: string; endTime: string; startedAt: string | null; lateMin: number; missed: boolean;
  endedAt: string | null; endOutside: boolean; endDistanceM: number | null; startDistanceM: number | null;
  reportText: string | null; reportPhotoUrl: string | null; reportAt: string | null;
};
export type TodayLessonItem = {
  groupId: number; groupName: string; filialName: string | null; startTime: string; endTime: string;
  state: LessonState; lesson: TeacherLessonRecord | null;
};
export type LessonGeo = { lat?: number; lng?: number; accuracy?: number };

export const getTodayLessons = () => teacherRequest<{ date: string; lessons: TodayLessonItem[] }>('/teacher/lessons/today');
export const startTeacherLesson = (input: { groupId: number; startTime: string } & LessonGeo) =>
  teacherRequest<TeacherLessonRecord>('/teacher/lessons/start', { method: 'POST', body: JSON.stringify(input) });
export const endTeacherLesson = (id: number, geo: LessonGeo) =>
  teacherRequest<TeacherLessonRecord & { geoFlag: string | null }>(`/teacher/lessons/${id}/end`, { method: 'POST', body: JSON.stringify(geo) });
export const saveLessonReport = (id: number, input: { text: string; photoUrl?: string | null }) =>
  teacherRequest<TeacherLessonRecord>(`/teacher/lessons/${id}/report`, { method: 'PUT', body: JSON.stringify(input) });
export async function uploadLessonPhoto(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const result = await teacherRequest<{ url: string }>('/uploads/image', { method: 'POST', body: form });
  return result.url;
}
