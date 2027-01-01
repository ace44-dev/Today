import type { PartnerMe } from '../services/salesApi';
import { telegram } from '../telegram/mobile/telegramChrome';

const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

const TOKEN_KEY = 'today_student_token';
const USER_KEY = 'today_student_user';

export interface StudentUser {
  id: number;
  fullName: string;
  grade: string;
  role: 'student';
}

export interface StudentProfile {
  id: number;
  fullName: string;
  grade: string;
  admissionLevel: string;
  groupId: number;
  groupName: string;
  schedule: Array<{ day_of_week: number; start_time: string; end_time: string }>;
  schoolName: string;
  filialName: string;
  coins: number;
  streak: number;
  averageGrade: number | null;
  leaderboard: LeaderboardEntry[];
  teacherName: string | null;
  teacherPhone: string | null;
  notifyEnabled: boolean;
  telegramLinked: boolean;
  attendance: { total: number; present: number; late: number; absent: number };
  rank: { place: number; size: number } | null;
}

export interface LeaderboardEntry {
  fullName: string;
  averageGrade: string | null;
  attended: number;
}

export interface StudentDashboard {
  student: { id: number; fullName: string; grade: string; groupName: string; schoolName: string };
  coins: number;
  streak: number;
  recentGrades: Array<{
    lessonDate: string;
    topic: string;
    groupName: string;
    lessonGrade: number | null;
    homeworkGrade: number | null;
    conductGrade: number | null;
    attendance: string;
  }>;
  leaderboard: LeaderboardEntry[];
  upcomingLessons: Array<{ id: number; lessonDate: string; topic: string; homework: string; hasHomework: boolean }>;
}

export interface HomeworkItem {
  lessonId: number;
  lessonDate: string;
  topic: string;
  homework: string;
  materialUrl: string | null;
  materialName: string;
  submissionFileUrl: string | null;
  submissionStatus: 'pending' | 'approved' | 'rejected' | null;
  submissionAnswer: string | null;
  reviewNote: string | null;
  groupName: string;
}

export interface ShopItem {
  id: number;
  title: string;
  description: string;
  costCoins: number;
  imageUrl: string | null;
  category: string;
  /** null — cheklanmagan */
  stock: number | null;
}

export interface ShopData {
  coins: number;
  items: ShopItem[];
  purchases: Array<{ id: number; costCoins: number; createdAt: string; title: string; description: string; imageUrl: string | null }>;
}

export function getStudentToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStudentUser(): StudentUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as StudentUser; } catch { return null; }
}

export function isStudentLoggedIn(): boolean {
  return Boolean(getStudentToken() && getStudentUser());
}

export function logoutStudent(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) };
  if (auth) {
    const token = getStudentToken();
    if (!token) throw new Error('Öquvçi hisobi bilan kiring.');
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray((payload as { message?: string[] }).message)
      ? (payload as { message: string[] }).message.join(' ')
      : (payload as { message?: string }).message;
    if (response.status === 401) logoutStudent();
    throw new Error(message || 'Sörovni bajarib bölmadi.');
  }
  return payload as T;
}

export async function loginStudent(accessCode: string, password: string) {
  const result = await request<{
    accessToken: string;
    user: StudentUser;
  }>('/student/login', {
    method: 'POST',
    body: JSON.stringify({ accessCode, password, ...(telegram()?.initData ? { initData: telegram()?.initData } : {}) }),
  }, false);
  localStorage.setItem(TOKEN_KEY, result.accessToken);
  localStorage.setItem(USER_KEY, JSON.stringify(result.user));
  return result;
}

/** Telefon qutisi: bugun topshirilganmi va QR skanerlanganda yozish. */
export const getStudentPhone = () => request<{ handedAt: string | null }>('/student/phone');
export const sendStudentPhone = (code: string) =>
  request<{ handedAt: string }>('/student/phone', { method: 'POST', body: JSON.stringify({ code }) });
export const setStudentNotifications = (enabled: boolean) =>
  request<{ notifyEnabled: boolean }>('/student/notifications', { method: 'POST', body: JSON.stringify({ enabled }) });
/** Chiqishda Telegram bog'lanishini uzadi; xato bo'lsa chiqishga xalaqit bermaydi. */
export const unlinkStudentTelegram = () => request<unknown>('/student/telegram/unlink', { method: 'POST' }).catch(() => undefined);
export const getStudentMe = () => request<StudentProfile>('/student/me');
export const getStudentDashboard = () => request<StudentDashboard>('/student/dashboard');
export interface StudentAnnouncement {
  id: number; title: string; body: string; createdAt: string;
  kind?: 'note' | 'exam' | 'event' | 'meeting'; eventAt?: string | null; place?: string | null;
}
export const getStudentAnnouncements = () => request<StudentAnnouncement[]>('/student/announcements');
export const getStudentHomework = () => request<{ homework: HomeworkItem[] }>('/student/homework');
export const submitHomework = (lessonId: number, answer: string, fileUrl?: string) =>
  request<{ saved: boolean; status: string; coinsAwarded: number }>(`/student/homework/${lessonId}/submit`, {
    method: 'POST', body: JSON.stringify({ answer, ...(fileUrl ? { fileUrl } : {}) }),
  });

/** Uy vazifasi uchun rasm yoki PDF yuklaydi; saqlangan fayl yo'lini qaytaradi. */
export async function uploadStudentFile(file: File): Promise<string> {
  const token = getStudentToken();
  if (!token) throw new Error('Öquvçi hisobi bilan kiring.');
  const isPdf = file.type === 'application/pdf';
  if (file.size > (isPdf ? 20 : 5) * 1024 * 1024) throw new Error(`Fayl hajmi ${isPdf ? 20 : 5} MB dan oşmasligi kerak.`);
  const body = new FormData();
  body.append('file', file);
  const response = await fetch(`${API_URL}/uploads/${isPdf ? 'document' : 'image'}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
  const payload = await response.json().catch(() => ({})) as { url?: string; message?: string | string[] };
  if (!response.ok || !payload.url) throw new Error((Array.isArray(payload.message) ? payload.message.join(' ') : payload.message) || 'Faylni yuklab bölmadi.');
  return payload.url;
}
export const getStudentShop = () => request<ShopData>('/student/shop');
export const buyShopItem = (itemId: number) =>
  request<{ bought: boolean; title: string; coinsLeft: number }>('/student/shop/buy', {
    method: 'POST', body: JSON.stringify({ itemId }),
  });

export interface StudentAccount {
  linked: boolean;
  payments: Array<{ id: number; amount: number; method: string; paidAt: string; groupName: string | null }>;
  finance: { monthly: number; paid: number; debt: number } | null;
  exams: Array<{ subject: string; score: number; total: number; level: number; completedAt: string }>;
  cefr: { claimed: string; confirmed: boolean } | null;
}
export const getStudentAccount = () => request<StudentAccount>('/student/account');

/* ---- Mavzu bo'yicha uy vazifasi testlari (3 daraja) ---- */
export type TopicTestLevel = {
  testId: number; level: number; passPercent: number; questionCount: number; locked: boolean;
  done: boolean; retry?: boolean; attemptNo?: number; percent: number | null; passed: boolean | null; fault: 'teacher' | 'student' | null; correct: number | null; total: number | null;
};
export type TopicTestUnit = { unitId: number; title: string; lessonDate: string; levels: TopicTestLevel[] };
export type TopicTestOpen = { testId: number; level: number; title: string; passPercent: number; questions: Array<{ text: string; options: string[] }> };
export type TopicTestResult = { correct: number; total: number; percent: number; passed: boolean; fault: 'teacher' | 'student' | null; passPercent: number };
export const getTopicTests = () => request<TopicTestUnit[]>('/student/topic-tests');
export const openTopicTest = (testId: number) => request<TopicTestOpen>(`/student/topic-tests/${testId}`);
export const submitTopicTest = (testId: number, answers: Array<number | null>) =>
  request<TopicTestResult>(`/student/topic-tests/${testId}/submit`, { method: 'POST', body: JSON.stringify({ answers }) });

export const getStudentPartner = () => request<PartnerMe>('/partners/me');

export type FeedbackAnswer = 'no' | 'yes';
export type FeedbackItem = { target: 'lesson' | 'support' | 'manager' | 'accountant'; refId: string; title: string; subjectName: string | null; questions: Array<{ id: number; text: string }> };
export const getPendingFeedback = () => request<{ coin: number; items: FeedbackItem[] }>('/student/feedback/pending');
export const submitFeedback = (target: FeedbackItem['target'], refId: string, answers: Record<number, FeedbackAnswer>) =>
  request<{ saved: boolean; coinsAwarded: number }>('/student/feedback', { method: 'POST', body: JSON.stringify({ target, refId, answers }) });

/** Xohlagan payt fikr bildirish: kim haqida yozish mumkin (guruh o'qituvchisi, menejeri, moliyachisi). */
export type CommentPerson = { userId: number; name: string; role: string };
export const getCommentPeople = () => request<CommentPerson[]>('/student/feedback/people');
export const sendComment = (subjectUserId: number, text: string) =>
  request<{ ok: true }>('/student/feedback/comment', { method: 'POST', body: JSON.stringify({ subjectUserId, text }) });

export type SupportSlot = { date: string; hour: number; free: number };
export type SupportSlotsView = {
  capacity: number; maxBookings: number;
  supports: Array<{ userId: number; name: string; slots: SupportSlot[] }>;
  mine: Array<{ id: number; supportUserId: number; supportName: string; date: string; hour: number }>;
};
export const getSupportSlots = () => request<SupportSlotsView>('/student/support-slots');
export const bookSupportSlot = (supportUserId: number, date: string, hour: number) =>
  request<{ id: number }>('/student/support-slots', { method: 'POST', body: JSON.stringify({ supportUserId, date, hour }) });
export const cancelSupportSlot = (id: number) => request<{ cancelled: boolean }>(`/student/support-slots/${id}/cancel`, { method: 'POST' });

/** Support belgilagan dars: o'quvchi "Boraman" yoki "Bora olmayman" deb javob beradi. */
export type StudentSupportLesson = {
  id: number; scheduledDate: string; scheduledHour: number | null; roomName: string | null; online: boolean; meetLink: string | null;
  confirmStatus: 'pending' | 'yes' | 'no' | null; supportTeacherName: string | null; topic: string; lessonTopic: string; kind: 'absence' | 'retake';
};
export const getStudentSupportLessons = () => request<StudentSupportLesson[]>('/student/support-lessons');
export const confirmSupportLesson = (id: number, answer: 'yes' | 'no') =>
  request<{ ok: true }>(`/student/support-lessons/${id}/confirm`, { method: 'POST', body: JSON.stringify({ answer }) });
