import { getAdminToken, logoutAdmin, redirectToLogin } from './auth';
import { demoDashboard, demoGroup, demoJournal, demoJournalRange, demoStudent, isTeacherDemo } from './teacherDemo';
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
};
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
    throw new Error('O‘qituvchi hisobi bilan kiring.');
  }
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...init.headers, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401 || response.status === 403) {
    logoutAdmin();
    redirectToLogin();
    throw new Error('O‘qituvchi sessiyasi tugagan. Qayta kiring.');
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    throw new Error(message || 'So‘rovni bajarib bo‘lmadi.');
  }
  return payload as T;
}

export const getTeacherDashboard = (): Promise<TeacherDashboardData> => isTeacherDemo() ? Promise.resolve(demoDashboard()) : teacherRequest<TeacherDashboardData>('/school/teacher/dashboard');
export const getTeacherGroup = (id: number): Promise<TeacherGroupData> => isTeacherDemo() ? Promise.resolve(demoGroup(id) as TeacherGroupData) : teacherRequest<TeacherGroupData>(`/school/teacher/groups/${id}`);
type TeacherGroupData = {
  group: Omit<TeacherGroup, 'studentCount' | 'averageGrade' | 'nextLessonDate'>;
  students: Array<{ id: number; fullName: string; grade: string; admissionLevel: string; averageGrade: number | null; attendedLessons: number; journalCount: number }>;
  lessonPlans: Array<{ id: number; lessonDate: string; topic: string; homework: string }>;
  metrics: { averageGrade: number | null; absentCount: number; issueCount: number };
};
export const getTeacherJournal = (groupId: number, date: string): Promise<LessonJournalData> => isTeacherDemo() ? Promise.resolve(demoJournal(groupId, date)) :
  teacherRequest<LessonJournalData>(`/school/teacher/groups/${groupId}/journal?date=${encodeURIComponent(date)}`);
export const getTeacherJournalRange = (groupId: number, from: string, to: string): Promise<{ lessons: JournalLessonSummary[] }> => isTeacherDemo() ? Promise.resolve(demoJournalRange(groupId, from, to)) :
  teacherRequest<{ lessons: JournalLessonSummary[] }>(`/school/teacher/groups/${groupId}/journal/range?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
export const saveTeacherJournal = (groupId: number, input: JournalSaveInput): Promise<{ saved: boolean }> => isTeacherDemo() ? Promise.resolve({ saved: true }) :
  teacherRequest<{ saved: boolean }>(`/school/teacher/groups/${groupId}/journal`, {
    method: 'PUT', body: JSON.stringify(input),
  });
export const getTeacherStudent = (id: number): Promise<ReturnType<typeof demoStudent>> => isTeacherDemo() ? Promise.resolve(demoStudent(id)) : teacherRequest<{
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
}>(`/school/teacher/students/${id}`);

/** Uyga vazifa PDF idan AI vazifa matnini tayyorlaydi (hech narsa saqlanmaydi). */
export function analyzeHomeworkPdf(file: File, topic?: string): Promise<{ homework: string; pages: number; truncated: boolean }> {
  if (isTeacherDemo()) return Promise.reject(new Error('Demo rejimda PDF tahlili ishlamaydi.'));
  const body = new FormData();
  body.append('file', file);
  if (topic) body.append('topic', topic);
  return teacherRequest('/school/teacher/homework/analyze', { method: 'POST', body });
}
